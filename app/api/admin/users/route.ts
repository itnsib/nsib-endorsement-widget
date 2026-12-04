/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import { NextResponse } from "next/server";
import { createUser, currentUser, listUsers, WIDGET_KEYS } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!user.isAdmin) return NextResponse.json({ error: "Admins only" }, { status: 403 });
  return null;
}

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  return NextResponse.json({ users: await listUsers(), widgets: WIDGET_KEYS });
}

/** Add a user. Responds with their temporary password (shown once). */
export async function POST(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  const result = await createUser({
    email: typeof body?.email === "string" ? body.email : "",
    name: typeof body?.name === "string" ? body.name : "",
    widgets: body?.widgets,
    isAdmin: body?.isAdmin === true,
  });
  return NextResponse.json(result, { status: "error" in result ? 400 : 200 });
}
