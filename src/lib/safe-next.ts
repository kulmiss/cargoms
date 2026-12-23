/**
 * The page to open after login ("/login?next=/shipments"). Only a page of our own system is allowed.
 * Before, "/\evil.com" passed the check: browsers read "\" as "/", so the link went to another website
 * right after login (a false login page there could then ask for the password again).
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  // No "//host", no "\" anywhere, and no hidden letters (tab, new line) that browsers take out.
  if (next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f\u007f]/.test(next)) return "/";
  try {
    const base = "http://our.site";
    const u = new URL(next, base);
    if (u.origin !== base) return "/";
    return u.pathname + u.search + u.hash;
  } catch {
    return "/";
  }
}
