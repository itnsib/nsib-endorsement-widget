/**
 * Since: 2026-12-04
 */
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getEndReport } from "@/lib/zoho";
import { cleanPeriod } from "@/lib/endorsement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Per-handler Created / Ongoing / Closed. ?period= (see periodRange in lib/endorsement); refresh=1. */
export async function GET(req: Request) {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const { period, from, to } = cleanPeriod(q.get("period"));
  try {
    return NextResponse.json(await getEndReport(period, from, to, q.get("refresh") === "1"));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to load" }, { status: 502 });
  }
}
