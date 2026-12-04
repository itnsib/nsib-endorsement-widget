/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import { NextResponse } from "next/server";
import { changePassword } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const result = await changePassword(str(body?.email), str(body?.currentPassword), str(body?.newPassword));
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
