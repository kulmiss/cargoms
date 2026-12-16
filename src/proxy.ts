// Runs before every request (Next.js "proxy"). On the real https website it makes sure
// nobody uses plain http, and tells browsers to always use https (HSTS).
import { NextResponse, type NextRequest } from "next/server";
import { httpsCheck, isHttpsSite } from "@/lib/https";
// Same name as SESSION_COOKIE in lib/auth.ts (not imported, so this file stays small).
const SESSION_COOKIE = "cms_session";

export function proxy(req: NextRequest) {
  const get = (n: string) => req.headers.get(n);
  const block = httpsCheck(req.method, req.nextUrl.pathname + req.nextUrl.search, get);
  if (block?.location) return NextResponse.redirect(block.location, block.status);
  if (block) return NextResponse.json({ error: "Please use the safe address that starts with https://" }, { status: block.status });
  // The main address "/": people who are not logged in see the public landing page.
  // Staff who are logged in see their home page as before.
  const res = req.nextUrl.pathname === "/" && !req.cookies.get(SESSION_COOKIE)?.value
    ? NextResponse.rewrite(new URL("/welcome", req.url))
    : NextResponse.next();
  if (isHttpsSite()) res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
