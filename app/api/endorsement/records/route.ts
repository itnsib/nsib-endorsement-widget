/**
 * Since: 2026-12-04
 */
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getEndRecords } from "@/lib/zoho";
import { cleanPeriod, METRICS, type Metric } from "@/lib/endorsement";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The endorsements behind one number. ?period= &metric=created|ongoing&person= (none = whole team). */
export async function GET(req: Request) {
  if (!(await currentUser())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const { from, to } = cleanPeriod(q.get("period"));
  const metric = METRICS.includes(q.get("metric") as Metric) ? (q.get("metric") as Metric) : "created";
  try {
    const records = await getEndRecords(from, to, metric, q.get("person") || undefined);
    return NextResponse.json({ total: records.length, records });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed to load" }, { status: 502 });
  }
}
