// The browser's own guard (Content-Security-Policy): what a page may load, and where it may send data.
// If an attacker ever gets own code into a page, it can not load more code from another website
// and can not send customer data away with it.
// It is made for each request in proxy.ts, not in next.config.ts: that file is read when the app is BUILT, and
// S3_PUBLIC_URL is only known when it RUNS. A header in next.config.ts also replaced the stronger one of the photos.
type Env = Record<string, string | undefined>;

const originOf = (url: string | undefined) => {
  try {
    return url ? new URL(url).origin : "";
  } catch {
    return "";
  }
};

/** For uploaded photos and logos: no scripts at all, also when someone opens the file in its own tab. */
export const FILE_POLICY = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'; sandbox";

export function contentPolicy(pathname: string, env: Env = process.env) {
  if (pathname.startsWith("/api/v1/files/")) return FILE_POLICY;
  const dev = env.NODE_ENV === "development"; // "npm run dev" needs more to refresh the page by itself
  const photos = originOf(env.S3_PUBLIC_URL); // photos in cloud storage
  return [
    "default-src 'self'",
    // 'unsafe-inline': Next.js puts small scripts inside the page itself.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.tile.openstreetmap.org${photos ? ` ${photos}` : ""}`, // tiles = the map
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "media-src 'self' blob:",
    "frame-src 'self'", // the hidden print page
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ].join("; ");
}
