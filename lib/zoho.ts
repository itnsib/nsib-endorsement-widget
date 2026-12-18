/**
 * Since: 2026-12-04
 * The Zoho token code is copied from the BPD widgets (Vinodkumar), unchanged.
 */
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import {
  buildReport, displayFor, DONE_STAGES, TEAM,
  type EndRecord, type EndReport, type Metric,
} from "./endorsement";

// ── Endorsements, live from Zoho CRM (UAE), module "Endorsment" ──────────────────

const DC = process.env.ZOHO_DC ?? "ae";
const ZOHO_ACCOUNTS_BASE = `https://accounts.zoho.${DC}`;
const ZOHO_API_BASE = `https://www.zohoapis.${DC}`;
export const ZOHO_ORG_DOMAIN = process.env.ZOHO_ORG_DOMAIN ?? "org170000511472";
const SAFETY_WINDOW_MS = 60_000;
const REFRESH_MAX_ATTEMPTS = 3;
const PAGE = 2000;
const MAX_PAGES = 40;

const MODULE = "Endorsment"; // Zoho's spelling of the module API name.

let _sql: NeonQueryFunction<false, false> | null = null;
function sql(strings: TemplateStringsArray, ...values: unknown[]) {
  if (!_sql) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    _sql = neon(process.env.DATABASE_URL, { fetchOptions: { cache: "no-store" } });
  }
  return _sql(strings, ...values);
}

type StoredTokens = { access_token: string; refresh_token: string; expires_at: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: Date }> {
  const id = process.env.ZOHO_CLIENT_ID;
  const secret = process.env.ZOHO_CLIENT_SECRET;
  if (!id || !secret) throw new Error("ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET not set");
  const body = new URLSearchParams({ grant_type: "refresh_token", client_id: id, client_secret: secret, refresh_token: refreshToken });
  let lastError = "";
  for (let attempt = 1; attempt <= REFRESH_MAX_ATTEMPTS; attempt++) {
    const res = await fetch(`${ZOHO_ACCOUNTS_BASE}/oauth/v2/token`, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, cache: "no-store",
    });
    const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: string };
    if (res.ok && json.access_token) return { accessToken: json.access_token, expiresAt: new Date(Date.now() + (json.expires_in ?? 3600) * 1000) };
    lastError = json.error ?? res.statusText;
    if (attempt < REFRESH_MAX_ATTEMPTS) await sleep(attempt * 1200);
  }
  throw new Error(`Zoho refresh failed: ${lastError}`);
}

async function getStoredTokens(): Promise<StoredTokens | null> {
  const rows = (await sql`select access_token, refresh_token, expires_at from zoho_tokens where id = 1`) as StoredTokens[];
  return rows[0] ?? null;
}

async function getAccessToken(): Promise<string> {
  const stored = await getStoredTokens();
  if (!stored) throw new Error("No Zoho token stored yet (zoho_tokens). Set up any Top 10 widget's Zoho sign-in first.");
  const isFresh = (t: StoredTokens) => new Date(t.expires_at).getTime() - Date.now() > SAFETY_WINDOW_MS;
  if (isFresh(stored)) return stored.access_token;
  try {
    const minted = await refreshAccessToken(stored.refresh_token);
    await sql`update zoho_tokens set access_token = ${minted.accessToken}, expires_at = ${minted.expiresAt.toISOString()}, updated_at = now() where id = 1`;
    return minted.accessToken;
  } catch (err) {
    const latest = await getStoredTokens();
    if (latest && isFresh(latest)) return latest.access_token;
    throw err;
  }
}

type Row = Record<string, unknown>;

async function coql(token: string, query: string): Promise<{ data: Row[]; more: boolean }> {
  const res = await fetch(`${ZOHO_API_BASE}/crm/v6/coql`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Zoho-oauthtoken ${token}` },
    body: JSON.stringify({ select_query: query }), cache: "no-store",
  });
  if (res.status === 204) return { data: [], more: false };
  if (!res.ok) throw new Error(`Zoho COQL failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as { data?: Row[]; info?: { more_records?: boolean } };
  return { data: json.data ?? [], more: Boolean(json.info?.more_records) };
}

/** Every page of a query (the query must end before "limit"). */
async function fetchAll(token: string, selectFrom: string, where: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, more } = await coql(token, `${selectFrom} where ${where} order by id limit ${page * PAGE}, ${PAGE}`);
    out.push(...data);
    if (!more) break;
  }
  return out;
}

const text = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "object") { const o = v as { name?: string }; return (o.name ?? "").toString().trim(); }
  return String(v).trim();
};
const amount = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) && n ? n : null;
};
const quote = (s: string) => `'${s.replace(/'/g, "\\'")}'`;
const inList = (names: readonly string[]) => names.map((n) => quote(n)).join(", ");

/** The `Handler in (...)` or `Handler = '...'` clause for the whole team or one member. */
const handlerClause = (person?: string) => (person ? `Handler = ${quote(person)}` : `Handler in (${inList(TEAM)})`);

/** Created: endorsements whose Endorsement_Date is in the period (report "IT Endorsement"). */
const createdWhere = (from: string, to: string, person?: string) =>
  `((Endorsement_Date between '${from}' and '${to}') and (${handlerClause(person)}))`;
/** Ongoing: a live backlog — not in a finished stage; the period does not apply (report "IT Endorsement_ongoing"). */
const ongoingWhere = (person?: string) =>
  `((${handlerClause(person)}) and (Endorsement_Stages not in (${inList(DONE_STAGES)})))`;
/**
 * Closed: finished endorsements in the period. Two kinds:
 *  - Completed: stage "Endorsement Process completed", bucketed by Endorsement_Completed_date.
 *  - Stagnant: stage "Stagnant" (no completion date), bucketed by Modified_Time — when it went stagnant.
 */
const closedWhere = (from: string, to: string, person?: string) =>
  `((((Endorsement_Stages = 'Endorsement Process completed') and (Endorsement_Completed_date between '${from}' and '${to}')) `
  + `or ((Endorsement_Stages = 'Stagnant') and (Modified_Time between '${from}T00:00:00+04:00' and '${to}T23:59:59+04:00'))) `
  + `and (${handlerClause(person)}))`;

// Cache the whole report per date range, briefly, per server instance.
const CACHE_MS = Number(process.env.CACHE_TTL_SECONDS ?? "300") * 1000;
const reportCache = new Map<string, { at: number; report: EndReport }>();

/** Count endorsements per handler for the table (fetch Handler rows, count in code). */
export async function getEndReport(period: string, from: string, to: string, force = false): Promise<EndReport> {
  const key = `${from}|${to}`;
  const hit = reportCache.get(key);
  if (!force && hit && Date.now() - hit.at < CACHE_MS) return { ...hit.report, period };
  const token = await getAccessToken();

  const [created, ongoing, closed] = await Promise.all([
    fetchAll(token, `select Handler from ${MODULE}`, createdWhere(from, to)),
    fetchAll(token, `select Handler from ${MODULE}`, ongoingWhere()),
    fetchAll(token, `select Handler from ${MODULE}`, closedWhere(from, to)),
  ]);

  const counts: { metric: Metric; name: string; n: number }[] = [];
  const tally = (metric: Metric, rows: Row[]) => {
    const per = new Map<string, number>();
    for (const r of rows) {
      const name = displayFor(text(r.Handler));
      if (name) per.set(name, (per.get(name) ?? 0) + 1);
    }
    for (const [name, n] of per) counts.push({ metric, name, n });
  };
  tally("created", created);
  tally("ongoing", ongoing);
  tally("closed", closed);

  const report = buildReport(period, from, to, counts);
  reportCache.set(key, { at: Date.now(), report });
  return report;
}

/** The endorsements behind one number, for the pop-up. person = handler name (none = the whole team). */
export async function getEndRecords(from: string, to: string, metric: Metric, person?: string): Promise<EndRecord[]> {
  const token = await getAccessToken();
  const where = metric === "ongoing" ? ongoingWhere(person)
    : metric === "closed" ? closedWhere(from, to, person)
    : createdWhere(from, to, person);
  const rows = await fetchAll(token,
    `select Name, Enquiry_Name.Deal_Name, Endorsement_Date, Type_of_Endorsement, Endorsement_Stages, Endorsement_Number, Insurance_Provider, PREMIUM_AMOUNT, Modified_Time, id from ${MODULE}`,
    where);
  return rows.map((d): EndRecord => ({
    date: text(d.Endorsement_Date),
    endorsementNo: text(d.Name),
    enquiry: text(d["Enquiry_Name.Deal_Name"]),
    type: text(d.Type_of_Endorsement),
    stage: text(d.Endorsement_Stages),
    number: text(d.Endorsement_Number),
    provider: text(d.Insurance_Provider),
    premium: amount(d.PREMIUM_AMOUNT),
    lastModified: text(d.Modified_Time),
    link: `https://crm.zoho.${DC}/crm/${ZOHO_ORG_DOMAIN}/tab/${MODULE}/${text(d.id)}`,
  })).sort((a, b) => b.date.localeCompare(a.date));
}
