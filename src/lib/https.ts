// HTTPS rules for the real website.
// "Behind Caddy" means: the Caddy web server (docker-compose.server.yml) takes the visitor's
// request first, makes it safe (https), and passes it to the app. Caddy throws away any
// X-Forwarded-* headers a visitor sends, so behind Caddy these headers can be trusted.
type Env = Record<string, string | undefined>;
type Get = (name: string) => string | null;

export const isHttpsSite = (env: Env = process.env) => (env.APP_URL ?? "").startsWith("https://");
export const trustProxy = (env: Env = process.env) => env.TRUST_PROXY === "true";

/** The visitor's address. Empty when we cannot know it safely (not behind Caddy). */
export function ipFrom(get: Get, env: Env = process.env) {
  if (!trustProxy(env)) return "";
  return placeOf((get("x-forwarded-for") ?? "").split(",")[0].trim());
}

/**
 * The place an address belongs to, for the "too many tries" limits. IPv4: the address itself.
 * IPv6: only the first half ("2001:db8:1:7::/64"). One home or phone gets that whole block, so a stranger could
 * take a new address for every guess and never reach a limit.
 */
export function placeOf(ip: string) {
  if (!ip.includes(":")) return ip;
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  const [left, right] = ip.toLowerCase().split("%")[0].split("::");
  const a = left ? left.split(":") : [];
  const b = right ? right.split(":") : [];
  const all = right === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return (
    all
      .slice(0, 4)
      .map((x) => x.replace(/^0+(?=.)/, ""))
      .join(":") + "::/64"
  );
}

/** On an https site: plain http pages go to https; plain http saves are refused. */
export function httpsCheck(
  method: string,
  pathAndQuery: string,
  get: Get,
  env: Env = process.env,
): { status: number; location?: string } | null {
  if (!isHttpsSite(env)) return null;
  if (pathAndQuery === "/api/health" || pathAndQuery.startsWith("/api/health?")) return null;
  if (get("x-forwarded-proto") === "https") return null;
  if (method === "GET" || method === "HEAD")
    return { status: 308, location: new URL(env.APP_URL!).origin + pathAndQuery };
  return { status: 403 };
}

const LOCAL =
  /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[^.]+|.+\.(local|lan|localhost))$/i; // [^.]+ = a name with no dots, like "cargoserver"

/** A problem that must stop the app from starting, or null when all is fine. */
export function appUrlProblem(env: Env = process.env): string | null {
  if (env.NODE_ENV !== "production") return null;
  let url: URL;
  try {
    url = new URL(env.APP_URL ?? "");
  } catch {
    return "APP_URL is missing or wrong. Set it to your https web address, for example https://cargo.yourcompany.com";
  }
  if (url.protocol === "https:")
    return trustProxy(env)
      ? null
      : "APP_URL is https, so the app must run behind Caddy. Set TRUST_PROXY=true (docker-compose.server.yml does this).";
  if (LOCAL.test(url.hostname)) return null; // this computer or the office network
  return `APP_URL is ${url.origin}. A real web address must use https. Use docker-compose.server.yml, which adds https.`;
}

const WEAK_DB_PASSWORDS = new Set(["", "postgres", "password", "123456", "admin"]);

/**
 * On a real web address (not this computer or the office network), the database password must not be
 * the easy default "postgres". A problem that must stop the app from starting, or null when all is fine.
 */
export function dbPasswordProblem(env: Env = process.env): string | null {
  if (env.NODE_ENV !== "production") return null;
  let host: string;
  let password: string;
  try {
    host = new URL(env.APP_URL ?? "").hostname;
    password = decodeURIComponent(new URL(env.DATABASE_URL ?? "").password);
  } catch {
    return null; // appUrlProblem tells about a wrong APP_URL; Prisma tells about a wrong DATABASE_URL
  }
  if (LOCAL.test(host)) return null;
  if (!WEAK_DB_PASSWORDS.has(password)) return null;
  return 'The database password is too easy. Set DB_PASSWORD in .env to a long password (letters and numbers only), then run the start command again. See "Database password" in docs/GOING-LIVE.md.';
}

const WEAK_ADMIN_PASSWORDS = new Set(["change-me-now", "demo1234", "password", "12345678", "admin123"]);

/**
 * The first super admin is made from SUPERADMIN_PASSWORD in the .env file. On a real web address it must not be
 * the example password "change-me-now" (it is written in the public guide) or a very short one: the first person
 * who logs in also sets up the authenticator app, so a stranger who knows the password would own the system.
 * A problem that must stop the setup, or null when all is fine. The demo website is not checked (its password is public).
 */
export function adminPasswordProblem(env: Env = process.env): string | null {
  if (env.NODE_ENV !== "production" || env.DEMO_MODE === "true") return null;
  let host: string;
  try {
    host = new URL(env.APP_URL ?? "").hostname;
  } catch {
    return null; // appUrlProblem tells about a wrong APP_URL
  }
  if (LOCAL.test(host)) return null;
  const p = env.SUPERADMIN_PASSWORD ?? "";
  if (p.length >= 10 && !WEAK_ADMIN_PASSWORDS.has(p.toLowerCase())) return null;
  return "SUPERADMIN_PASSWORD in .env is too easy. Set it to your own long password (10 letters and numbers or more), then run the start command again.";
}
