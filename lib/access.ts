/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import type { NextRequest } from "next/server";

// ── Office-only access ───────────────────────────────────────────────────────
// The widget opens only from the NSIB offices' public internet addresses. ALLOWED_IPS
// (comma-separated) overrides the list without a code change, e.g. when an office line changes.
const OFFICE_IPS = [
  "202.140.46.30", // India office
  "47.247.170.126", // India office (second line)
  "5.195.226.124", // Dubai office
];

export function allowedIps(): string[] {
  const fromEnv = (process.env.ALLOWED_IPS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return fromEnv.length ? fromEnv : OFFICE_IPS;
}

/** The visitor's public IP as Vercel sees it. */
export function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (req.ip ?? forwarded ?? req.headers.get("x-real-ip") ?? "").replace(/^::ffff:/, "");
}

const LOCAL = new Set(["127.0.0.1", "::1", ""]);

export function isAllowedIp(ip: string): boolean {
  // Local development (next dev) has no public IP to check.
  if (process.env.NODE_ENV !== "production" && LOCAL.has(ip)) return true;
  return allowedIps().includes(ip);
}
