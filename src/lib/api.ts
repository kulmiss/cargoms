import { ipFrom } from "@/lib/https";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getCurrentUser, can, type CurrentUser } from "./auth";
import { DRIVER_APP_OFF, isOn } from "./features";
import { recordRequest } from "./health";
import { localDayStart, moveDay } from "./dates";
import type { Handler } from "./api-types";
import { ApiError } from "./api-error";
import { once } from "./once";

export { ApiError };

export const fail = (status: number, message: string, field?: string): never => {
  throw new ApiError(status, message, field);
};

type Ctx = { req: Request; user: CurrentUser; params: Record<string, string> };
type PublicCtx = { req: Request; user: CurrentUser | null; params: Record<string, string> };

type Opts = {
  perm?: string | string[];
  feature?: string | string[];
  public?: boolean;
  /** This makes something new. The same form sent again (header "x-form-key") saves only once: see once.ts. */
  once?: boolean;
  /** The driver app may ask this also while its switch is off (to see that it is off). */
  appOff?: boolean;
};

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function route<T>(opts: Opts & { public: true }, h: (c: PublicCtx) => Promise<T>): Handler<T>;
export function route<T>(opts: Opts, h: (c: Ctx) => Promise<T>): Handler<T>;
export function route<T>(opts: Opts, h: (c: Ctx) => Promise<T>): Handler<T> {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    const t0 = Date.now();
    let status = 200;
    try {
      if (crossSite(req)) fail(403, "This request came from another website. Please open the system and try again.");
      // An address like /shipments/%00: the database cannot read a zero byte.
      const params = noZeroBytes((await ctx?.params) ?? {}) as Record<string, string>;
      const user = await getCurrentUser();
      if (!opts.public && !user) fail(401, "Please log in again.");
      if (user?.app && !opts.public && !opts.appOff && !(await isOn("driver_app"))) fail(403, DRIVER_APP_OFF);
      for (const f of [opts.feature ?? []].flat()) {
        if (!(await isOn(f))) fail(403, "This feature is turned off.");
      }
      if (opts.perm && user) {
        const perms = [opts.perm].flat();
        if (!perms.some((p) => can(user, p))) fail(403, "You are not allowed to do this.");
      }
      // For a public route, user can be null here: the public overload above says so to its handler.
      const run = () => h({ req, user: user as CurrentUser, params });
      const formKey = opts.once && user ? req.headers.get("x-form-key") : null;
      const out = formKey
        ? await once(user!.id, formKey, (await readLimited(req.clone(), MAX_JSON_BYTES)).toString("utf8"), run)
        : await run();
      if (out instanceof Response) {
        status = out.status;
        return out;
      }
      return json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof ApiError) {
        status = e.status;
        return json({ error: e.message, field: e.field }, e.status);
      }
      if (e instanceof ZodError) {
        status = 400;
        // "field" = the box with the problem. The screen marks it red.
        return json({ error: zodText(e), field: e.issues[0]?.path.map(String).join(".") || undefined }, 400);
      }
      // Prisma "record not found" (P2025): the thing does not exist, or someone just removed it.
      if ((e as { code?: string })?.code === "P2025" || (e as Error)?.name === "NotFoundError") {
        status = 404;
        return json({ error: "Not found. It may have been removed. Please open the list again." }, 404);
      }
      // Prisma "unique" (P2002): the same thing was saved twice at the same moment (two clicks).
      if ((e as { code?: string })?.code === "P2002") {
        status = 409;
        return json(
          { error: "This already exists. It may have been saved by a second click. Please open the list again." },
          409,
        );
      }
      // Prisma "foreign key" (P2003): a picked thing (city, country, role...) does not exist.
      if ((e as { code?: string })?.code === "P2003") {
        status = 400;
        return json(
          { error: "Something you picked does not exist any more. Please open the page again and pick again." },
          400,
        );
      }
      // Prisma "busy" (P2024 no free database connection, P2028 the save waited too long, P2034 two saves
      // touched the same rows and one had to stop): nothing was saved. Ask to try again, not "error 500".
      if (["P2024", "P2028", "P2034"].includes((e as { code?: string })?.code ?? "")) {
        console.error(e);
        status = 503;
        return json({ error: "The system is very busy right now. Nothing was saved. Please try again." }, 503);
      }
      console.error(e);
      status = 500;
      return json({ error: "Something went wrong. Please try again." }, 500);
    } finally {
      recordRequest(new URL(req.url).pathname, Date.now() - t0, status);
    }
  };
}

/**
 * Stop requests that another website makes with our login cookie (CSRF).
 * Only changes (POST, PUT, PATCH, DELETE) are checked. Apps that send "Authorization: Bearer" are fine,
 * because other websites cannot add that header.
 */
export function crossSite(req: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return false;
  if (req.headers.get("authorization")?.startsWith("Bearer ")) return false;
  if (req.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return true;
  }
  const ours = [
    req.headers.get("x-forwarded-host"),
    req.headers.get("host"),
    process.env.APP_URL ? new URL(process.env.APP_URL).host : null,
  ];
  return !ours.some((h) => h && h.split(",")[0].trim() === host);
}

/** Forms send small JSON. Anything bigger than this is refused early (photos use the upload, not this). */
export const MAX_JSON_BYTES = 1024 * 1024;

/** Read the request, but stop at the limit (also when the sender does not say the size). */
export async function readLimited(req: Request, max: number, tooBig = "This is too big. Please send less.") {
  if (Number(req.headers.get("content-length") ?? 0) > max) fail(413, tooBig);
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      fail(413, tooBig);
    }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const text = (await readLimited(req, MAX_JSON_BYTES)).toString("utf8");
  let data: unknown;
  try {
    data = noZeroBytes(JSON.parse(text));
  } catch {
    fail(400, "Bad request.");
  }
  return schema.parse(data);
}

/**
 * Takes the zero byte (\u0000) out of every text and name in a form. The database cannot store it:
 * before, one zero byte in any text box (a bad scanner or a copy and paste can type one) gave "Something went wrong".
 * Half an emoji (a text that was cut in the middle of one) cannot be stored too: it becomes "\ufffd".
 * The address values are cleaned the same way (see query()).
 */
export function noZeroBytes(v: unknown): unknown {
  if (typeof v === "string") return (v.includes("\u0000") ? v.replace(/\u0000/g, "") : v).toWellFormed();
  if (Array.isArray(v)) return v.map(noZeroBytes);
  if (v && typeof v === "object")
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [noZeroBytes(k) as string, noZeroBytes(x)]));
  return v;
}

/** The values after "?" in the address. A zero byte (%00) is taken out: the database cannot store it. */
export function query(req: Request) {
  const q = new URLSearchParams();
  for (const [k, v] of new URL(req.url).searchParams) q.append(k, v.replace(/\u0000/g, ""));
  return q;
}

/** A "YYYY-MM-DD" day from the address, as a Date. A wrong day gives a clear 400 (not a crash). */
/** The day is a LOCAL day in the person's time zone (Addis: 00:00 to 24:00 Addis time, not UTC). */
export function dayParam(value: string | null, endOfDay = false, timeZone = "Africa/Addis_Ababa"): Date | undefined {
  if (!value) return undefined;
  const ok =
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !isNaN(new Date(value).getTime()) &&
    value >= "2000" && // the database cannot read the year 0
    new Date(value).toISOString().slice(0, 10) === value;
  if (!ok) fail(400, "Bad date. Please use a real day, like 2026-12-15.");
  return endOfDay ? new Date(localDayStart(moveDay(value, 1), timeZone).getTime() - 1) : localDayStart(value, timeZone);
}

/** The visitor's address, or "" when it can't be known safely (see src/lib/https.ts). */
export function clientIp(req: Request) {
  return ipFrom((n) => req.headers.get(n));
}

// Easy names for fields that have no message of their own. Other names are split into words ("phoneLength" -> "phone length").
const FIELD_NAMES: Record<string, string> = {
  description: "More details",
  tagIds: "What is inside",
  declaredValue: "Value",
  lat: "Map place (latitude)",
  lng: "Map place (longitude)",
  amount: "Price",
  counted: "Counted money",
  airlineCost: "Airline cost",
  qty: "Number",
  awbNumber: "Air waybill number",
};
function fieldName(path: PropertyKey[]) {
  const key = [...path].reverse().find((p) => typeof p === "string") as string | undefined;
  if (!key) return "this box";
  return FIELD_NAMES[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}

/**
 * The error text for a form that did not pass the check. A rule with its own easy message shows that message.
 * A rule without one showed the library's words before, like 'Too small: expected string to have >=2 characters'
 * (not easy English). Now it says which box and what to do.
 */
export function zodText(e: ZodError) {
  const i = e.issues[0];
  if (!i) return "Please check the form.";
  const own = i.message && !/^(Invalid|Too small|Too big)\b/.test(i.message);
  if (own) return i.message;
  const name = fieldName(i.path);
  const Name = name.charAt(0).toUpperCase() + name.slice(1);
  if (i.code === "too_small" || i.code === "too_big") {
    const n = Number(i.code === "too_small" ? i.minimum : i.maximum);
    const exact = i.inclusive !== false;
    if (i.origin === "string")
      return i.code === "too_small"
        ? n <= 1
          ? `Please type the ${name}.`
          : `${Name} is too short. Please type at least ${n} letters.`
        : `${Name} is too long (${n} letters max).`;
    if (i.origin === "number" || i.origin === "bigint")
      return i.code === "too_small"
        ? `${Name} must be ${exact ? `${n} or more` : `more than ${n}`}.`
        : `${Name} must be ${exact ? `${n} or less` : `less than ${n}`}.`;
    if (i.origin === "array")
      return i.code === "too_small" ? `Please add at least ${n} in "${name}".` : `${Name}: ${n} at most.`;
  }
  return `Please check "${name}".`;
}
