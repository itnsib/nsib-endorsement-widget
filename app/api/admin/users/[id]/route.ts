/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import { NextResponse } from "next/server";
import { currentUser, deleteUser, resetUserPassword, updateUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function admin() {
  const user = await currentUser();
  if (!user) return { denied: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  if (!user.isAdmin) return { denied: NextResponse.json({ error: "Admins only" }, { status: 403 }) };
  return { user };
}

/** Change access, or `{ resetPassword: true }` for a new temporary password. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { denied, user } = await admin();
  if (denied) return denied;
  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Bad user id" }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  if (body?.resetPassword === true) return NextResponse.json(await resetUserPassword(id));
  // An admin can't lock themselves out.
  if (id === user.id && (body?.isAdmin === false || body?.active === false)) {
    return NextResponse.json({ error: "You can't remove your own admin access." }, { status: 400 });
  }
  await updateUser(id, {
    name: typeof body?.name === "string" ? body.name : undefined,
    widgets: body?.widgets,
    isAdmin: typeof body?.isAdmin === "boolean" ? body.isAdmin : undefined,
    active: typeof body?.active === "boolean" ? body.active : undefined,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const { denied, user } = await admin();
  if (denied) return denied;
  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Bad user id" }, { status: 400 });
  if (id === user.id) return NextResponse.json({ error: "You can't delete your own account." }, { status: 400 });
  await deleteUser(id);
  return NextResponse.json({ ok: true });
}
