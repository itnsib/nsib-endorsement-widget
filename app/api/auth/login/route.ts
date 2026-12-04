/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import { NextResponse } from "next/server";
import { signIn } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = typeof body?.email === "string" ? body.email : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return NextResponse.json({ ok: false, error: "Enter your email and password." }, { status: 400 });
  const result = await signIn(email, password);
  return NextResponse.json(result, { status: result.ok || result.changeRequired ? 200 : 401 });
}
