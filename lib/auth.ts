/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { cookies } from "next/headers";
import { THIS_WIDGET } from "@/lib/widget-id";

// â”€â”€ Widget sign-in â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Users live in the shared Neon DB, so one account (and one admin page) covers every widget:
// each user lists the widgets they may open. Passwords are scrypt-hashed; sessions are random
// tokens stored hashed. A password is good for 30 days â€” after that the user signs in with it
// once more and must choose a new one. New and reset accounts get a temporary password that
// must be changed on first sign-in.

// Its own connection, so the same file drops into any widget (shared Neon DB, DATABASE_URL).
let _sql: NeonQueryFunction<false, false> | null = null;
function sql(strings: TemplateStringsArray, ...values: unknown[]) {
  if (!_sql) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    _sql = neon(process.env.DATABASE_URL, { fetchOptions: { cache: "no-store" } });
  }
  return _sql(strings, ...values);
}

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "nsib_widget_session";
export const PASSWORD_MAX_AGE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
export const MIN_PASSWORD_LENGTH = 8;

/** Every widget a user can be given access to (each app's THIS_WIDGET). */
export const WIDGET_KEYS = ["bpdmotor", "bpdgeneral", "bpdim", "bpdgmi", "amnonmedical", "ammedical", "endorsement", "claims", "coordinators", "manager", "gmi", "im", "general", "motor", "data", "qc", "ludheen", "retail", "sme", "shilpa"] as const;

export { THIS_WIDGET };

type UserRow = {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  widgets: string[];
  is_admin: boolean;
  must_change: boolean;
  password_set_at: string;
  active: boolean;
  failed_attempts: number;
  locked_until: string | null;
};

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  isAdmin: boolean;
  widgets: string[];
  passwordExpiresAt: string;
};

let tablesReady = false;

export async function ensureAuthTables(): Promise<void> {
  if (tablesReady) return;
  await sql`
    create table if not exists widget_users (
      id               serial primary key,
      email            text        not null unique,
      name             text        not null default '',
      password_hash    text        not null,
      widgets          text[]      not null default '{}',
      is_admin         boolean     not null default false,
      must_change      boolean     not null default true,
      password_set_at  timestamptz not null default now(),
      active           boolean     not null default true,
      failed_attempts  integer     not null default 0,
      locked_until     timestamptz,
      created_at       timestamptz not null default now()
    )
  `;
  await sql`
    create table if not exists widget_sessions (
      token_hash  text primary key,
      user_id     integer     not null references widget_users(id) on delete cascade,
      widget      text        not null,
      created_at  timestamptz not null default now(),
      expires_at  timestamptz not null
    )
  `;
  tablesReady = true;
}

// â”€â”€ Passwords â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, keyHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

/** A readable temporary password, e.g. "Nsib-7Kq4-Xm2p" (no 0/O/1/l look-alikes). */
export function tempPassword(): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const part = () => Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join("");
  return `Nsib-${part()}-${part()}`;
}

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Use both letters and numbers.";
  return null;
}

const passwordExpiry = (u: Pick<UserRow, "password_set_at">) =>
  new Date(new Date(u.password_set_at).getTime() + PASSWORD_MAX_AGE_DAYS * DAY_MS);

const canOpenThisWidget = (u: Pick<UserRow, "is_admin" | "widgets">) =>
  u.is_admin || u.widgets.includes(THIS_WIDGET);

// â”€â”€ Sessions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function startSession(user: UserRow): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = passwordExpiry(user);
  await sql`
    insert into widget_sessions (token_hash, user_id, widget, expires_at)
    values (${hashToken(token)}, ${user.id}, ${THIS_WIDGET}, ${expiresAt.toISOString()})
  `;
  await sql`delete from widget_sessions where expires_at < now()`;
  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** The signed-in user for this request, or null (no / expired session, no access to this widget). */
export async function currentUser(): Promise<SessionUser | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await ensureAuthTables();
  const rows = (await sql`
    select u.* from widget_sessions s
    join widget_users u on u.id = s.user_id
    where s.token_hash = ${hashToken(token)} and s.widget = ${THIS_WIDGET} and s.expires_at > now()
  `) as UserRow[];
  const u = rows[0];
  if (!u || !u.active || u.must_change || !canOpenThisWidget(u) || passwordExpiry(u) <= new Date()) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    isAdmin: u.is_admin,
    widgets: u.widgets,
    passwordExpiresAt: passwordExpiry(u).toISOString(),
  };
}

export async function endSession(): Promise<void> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) {
    await ensureAuthTables();
    await sql`delete from widget_sessions where token_hash = ${hashToken(token)}`;
  }
  cookies().delete(SESSION_COOKIE);
}

// â”€â”€ Sign-in and password change â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export type SignInResult =
  | { ok: true }
  | { ok: false; error: string; changeRequired?: "first" | "expired" };

const normEmail = (email: string) => email.trim().toLowerCase();

/** Checks the email + password (with lockout). Returns the user only if the password is right. */
async function checkCredentials(email: string, password: string): Promise<{ user: UserRow } | { error: string }> {
  await ensureAuthTables();
  const rows = (await sql`select * from widget_users where email = ${normEmail(email)}`) as UserRow[];
  const u = rows[0];
  const wrong = { error: "Incorrect email or password." };
  if (!u || !u.active) return wrong;
  if (u.locked_until && new Date(u.locked_until) > new Date()) {
    return { error: `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` };
  }
  if (!(await verifyPassword(password, u.password_hash))) {
    const failed = u.failed_attempts + 1;
    if (failed >= MAX_FAILED) {
      await sql`update widget_users set failed_attempts = 0, locked_until = now() + ${LOCK_MINUTES}::int * interval '1 minute' where id = ${u.id}`;
      return { error: `Too many attempts. Try again after ${LOCK_MINUTES} minutes.` };
    }
    await sql`update widget_users set failed_attempts = ${failed} where id = ${u.id}`;
    return wrong;
  }
  await sql`update widget_users set failed_attempts = 0, locked_until = null where id = ${u.id}`;
  return { user: u };
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const checked = await checkCredentials(email, password);
  if ("error" in checked) return { ok: false, error: checked.error };
  const u = checked.user;
  if (!canOpenThisWidget(u)) return { ok: false, error: "You don't have access to this widget." };
  if (u.must_change) return { ok: false, error: "Please choose your own password.", changeRequired: "first" };
  if (passwordExpiry(u) <= new Date()) {
    return { ok: false, error: `Your password is over ${PASSWORD_MAX_AGE_DAYS} days old. Please choose a new one.`, changeRequired: "expired" };
  }
  await startSession(u);
  return { ok: true };
}

export async function changePassword(email: string, currentPassword: string, newPassword: string): Promise<SignInResult> {
  const problem = passwordProblem(newPassword);
  if (problem) return { ok: false, error: problem };
  if (newPassword === currentPassword) return { ok: false, error: "The new password must be different from the old one." };
  const checked = await checkCredentials(email, currentPassword);
  if ("error" in checked) return { ok: false, error: checked.error };
  const u = checked.user;
  if (!canOpenThisWidget(u)) return { ok: false, error: "You don't have access to this widget." };
  const hash = await hashPassword(newPassword);
  const updated = (await sql`
    update widget_users set password_hash = ${hash}, must_change = false, password_set_at = now()
    where id = ${u.id} returning *
  `) as UserRow[];
  // Signed-in sessions on other widgets used the old password: end them.
  await sql`delete from widget_sessions where user_id = ${u.id}`;
  await startSession(updated[0]);
  return { ok: true };
}

// â”€â”€ Admin: manage users â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export type AdminUserView = {
  id: number;
  email: string;
  name: string;
  widgets: string[];
  isAdmin: boolean;
  active: boolean;
  mustChange: boolean;
  passwordExpiresAt: string;
  createdAt: string;
};

export async function listUsers(): Promise<AdminUserView[]> {
  await ensureAuthTables();
  const rows = (await sql`select * from widget_users order by name, email`) as Array<UserRow & { created_at: string }>;
  return rows.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    widgets: u.widgets,
    isAdmin: u.is_admin,
    active: u.active,
    mustChange: u.must_change,
    passwordExpiresAt: passwordExpiry(u).toISOString(),
    createdAt: u.created_at,
  }));
}

const cleanWidgets = (widgets: unknown): string[] =>
  Array.isArray(widgets) ? WIDGET_KEYS.filter((k) => widgets.includes(k)) : [];

/** Creates a user with a temporary password (returned once, to hand over). */
export async function createUser(input: { email: string; name: string; widgets: unknown; isAdmin: boolean }): Promise<{ password: string } | { error: string }> {
  const email = normEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email." };
  await ensureAuthTables();
  const exists = (await sql`select 1 from widget_users where email = ${email}`) as unknown[];
  if (exists.length) return { error: "A user with this email already exists." };
  const password = tempPassword();
  await sql`
    insert into widget_users (email, name, password_hash, widgets, is_admin, must_change)
    values (${email}, ${input.name.trim()}, ${await hashPassword(password)}, ${cleanWidgets(input.widgets)}, ${!!input.isAdmin}, true)
  `;
  return { password };
}

export async function updateUser(id: number, input: { name?: string; widgets?: unknown; isAdmin?: boolean; active?: boolean }): Promise<void> {
  await ensureAuthTables();
  if (input.name !== undefined) await sql`update widget_users set name = ${input.name.trim()} where id = ${id}`;
  if (input.widgets !== undefined) await sql`update widget_users set widgets = ${cleanWidgets(input.widgets)} where id = ${id}`;
  if (input.isAdmin !== undefined) await sql`update widget_users set is_admin = ${input.isAdmin} where id = ${id}`;
  if (input.active !== undefined) {
    await sql`update widget_users set active = ${input.active} where id = ${id}`;
    if (!input.active) await sql`delete from widget_sessions where user_id = ${id}`;
  }
}

/** New temporary password; the user must change it on next sign-in. Signs them out everywhere. */
export async function resetUserPassword(id: number): Promise<{ password: string }> {
  await ensureAuthTables();
  const password = tempPassword();
  await sql`
    update widget_users set password_hash = ${await hashPassword(password)}, must_change = true,
      password_set_at = now(), failed_attempts = 0, locked_until = null
    where id = ${id}
  `;
  await sql`delete from widget_sessions where user_id = ${id}`;
  return { password };
}

export async function deleteUser(id: number): Promise<void> {
  await ensureAuthTables();
  await sql`delete from widget_users where id = ${id}`;
}
