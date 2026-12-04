/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import { NextResponse, type NextRequest } from "next/server";
import { clientIp, isAllowedIp } from "@/lib/access";

// Every request: office IP first, then a session cookie for the pages. The API routes check the
// session itself against the database (the cookie here is only a quick "go and sign in" hint).
const SESSION_COOKIE = "nsib_widget_session";
const PROTECTED_PAGES = new Set(["/", "/admin"]);

const restrictedPage = (ip: string) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Access restricted</title>
<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f1f5f9;color:#1f2937;
display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:16px}
.card{background:#fff;border-radius:16px;box-shadow:0 8px 30px rgba(15,23,42,.08);padding:32px;max-width:420px;text-align:center}
h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#475569;margin:6px 0}code{font-size:12px;color:#94a3b8}</style></head>
<body><div class="card"><h1>Access restricted</h1>
<p>This widget can only be opened from the NSIB India and Dubai offices.</p>
<p>Please connect from the office network, or contact IT.</p>
<p><code>Your IP: ${ip || "unknown"}</code></p></div></body></html>`;

export function middleware(req: NextRequest) {
  const ip = clientIp(req);
  const { pathname } = req.nextUrl;

  if (!isAllowedIp(ip)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Access is restricted to the NSIB offices." }, { status: 403 });
    }
    return new NextResponse(restrictedPage(ip.replace(/[^0-9a-fA-F:.]/g, "")), {
      status: 403,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  if (PROTECTED_PAGES.has(pathname) && !req.cookies.get(SESSION_COOKIE)) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // Everything except Next's own build files.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
