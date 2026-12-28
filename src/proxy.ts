// Runs before every request (Next.js "proxy"). On the real https website it makes sure
// nobody uses plain http, and tells browsers to always use https (HSTS).
import { NextResponse, type NextRequest } from "next/server";
import { contentPolicy } from "@/lib/csp";
import { httpsCheck, isHttpsSite } from "@/lib/https";
import { isClosed } from "@/lib/updating";
import { UPDATING_HEADER, UPDATING_TEXT } from "@/lib/updating-words";
// Same name as SESSION_COOKIE in lib/auth.ts (not imported, so this file stays small).
const SESSION_COOKIE = "cms_session";

export async function proxy(req: NextRequest) {
  // A broken address (like /t/%E0%A4) makes Next.js crash (500). Stop it here with a clear answer.
  try {
    decodeURIComponent(req.nextUrl.pathname);
  } catch {
    if (req.nextUrl.pathname.startsWith("/t/")) return NextResponse.redirect(new URL("/track", req.url), 303);
    return new NextResponse("Bad address. Please check the link.", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  const get = (n: string) => req.headers.get(n);
  const block = httpsCheck(req.method, req.nextUrl.pathname + req.nextUrl.search, get);
  if (block?.location) return NextResponse.redirect(block.location, block.status);
  if (block)
    return NextResponse.json(
      { error: "Please use the safe address that starts with https://" },
      { status: block.status },
    );
  // During an update people can look, but not save (see src/lib/updating.ts).
  const closed = await isClosed();
  if (closed && !["GET", "HEAD", "OPTIONS"].includes(req.method))
    return NextResponse.json(
      { error: UPDATING_TEXT },
      { status: 503, headers: { [UPDATING_HEADER]: "1", "Retry-After": "30", "Cache-Control": "no-store" } },
    );
  // The main address "/": people who are not logged in see the public landing page.
  // Staff who are logged in see their home page as before.
  const res =
    req.nextUrl.pathname === "/" && !req.cookies.get(SESSION_COOKIE)?.value
      ? NextResponse.rewrite(new URL("/welcome", req.url))
      : NextResponse.next();
  if (closed) res.headers.set(UPDATING_HEADER, "1"); // open screens show "Please wait"
  res.headers.set("Content-Security-Policy", contentPolicy(req.nextUrl.pathname));
  if (isHttpsSite()) res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
