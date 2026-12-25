import { mkdir, writeFile, readFile } from "fs/promises";
import { createHash, createHmac, randomBytes } from "crypto";
import path from "path";

// Keeps photos (payment proof, item photos, logos).
// STORAGE=local -> a folder on this computer. STORAGE=s3 -> cloud storage.

const ALLOWED = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/svg+xml", "svg"],
]);
export const MAX_UPLOAD = 6 * 1024 * 1024;

export function uploadDir() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "./uploads");
}

/** What kind of picture is this? We read the first bytes of the file. Returns null if it is not a picture we accept. */
export function sniffImage(data: Buffer, allowSvg = false): string | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (
    data.length >= 12 &&
    data.subarray(0, 4).toString("latin1") === "RIFF" &&
    data.subarray(8, 12).toString("latin1") === "WEBP"
  )
    return "image/webp";
  if (allowSvg) {
    // The WHOLE file is checked. Before, only the first 200,000 letters were: a script after that passed.
    const t = data.toString("utf8").toLowerCase();
    const looksSvg = startsWithSvgTag(t);
    const unsafe =
      /<([\w.-]+:)?(script|foreignobject|iframe|embed|object)|javascript:|[\s"'/]on[a-z]+\s*=|href\s*=\s*["']?(?!["'#]|data:image\/(png|jpe?g|gif|webp))/.test(
        t,
      );
    if (looksSvg && !unsafe) return "image/svg+xml";
  }
  return null;
}

/** Does the text start with <svg (after an optional <?xml ...?>, comments and <!doctype svg>)?
 * Done step by step, not with one big pattern: a big pattern can take minutes on a bad file
 * and freeze the server (this is called "ReDoS"). */
function startsWithSvgTag(t: string) {
  let i = 0;
  const skipSpace = () => {
    while (i < t.length && /\s/.test(t[i])) i++;
  };
  skipSpace();
  if (t.startsWith("<?xml", i)) {
    const end = t.indexOf(">", i);
    if (end < 0) return false;
    i = end + 1;
    skipSpace();
  }
  while (t.startsWith("<!--", i)) {
    const end = t.indexOf("-->", i + 4);
    if (end < 0) return false;
    i = end + 3;
    skipSpace();
  }
  if (t.startsWith("<!doctype svg", i)) {
    const end = t.indexOf(">", i);
    if (end < 0) return false;
    i = end + 1;
    skipSpace();
  }
  return t.startsWith("<svg", i) && (i + 4 === t.length || /[\s>/]/.test(t[i + 4]));
}

/** Is this one of our own uploaded files? (For links saved with payments and boxes.) */
export function isOurFile(url: string | null | undefined) {
  if (!url) return true;
  if (/^\/api\/v1\/files\/(proof|items|branding|damage)\/[\w./-]+$/.test(url) && !url.includes("..")) return true;
  const base = process.env.S3_PUBLIC_URL?.replace(/\/$/, "");
  return !!base && url.startsWith(base + "/") && !url.includes("..");
}

export async function saveFile(folder: string, type: string, data: Buffer): Promise<string> {
  const ext = ALLOWED.get(type);
  if (!ext) throw new Error("Only photos (JPG, PNG, WEBP, SVG) are allowed.");
  if (data.length > MAX_UPLOAD) throw new Error("The photo is too big (6 MB max).");
  const name = `${folder}/${new Date().toISOString().slice(0, 7)}/${randomBytes(12).toString("hex")}.${ext}`;
  if (process.env.STORAGE === "s3") {
    await s3Put(name, type, data);
    const base = process.env.S3_PUBLIC_URL?.replace(/\/$/, "");
    return base ? `${base}/${name}` : `/api/v1/files/${name}`;
  }
  const full = path.join(/*turbopackIgnore: true*/ uploadDir(), name);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return `/api/v1/files/${name}`;
}

/** A safe file name like "proof/2026-12/abc.png", or null. No "..", no "\\", only our 3 folders. */
export function cleanFileName(name: string) {
  const parts = name.split("/");
  if (name.includes("\\") || name.includes("\0") || parts.length < 2) return null;
  if (parts.some((p) => p === "" || p === "." || p === "..")) return null;
  if (!["proof", "items", "branding", "damage"].includes(parts[0])) return null;
  return parts.join("/");
}

export async function readLocalFile(name: string) {
  const safe = cleanFileName(name);
  if (!safe) throw new Error("Bad path");
  const dir = uploadDir();
  const full = path.join(/*turbopackIgnore: true*/ dir, safe);
  if (!full.startsWith(dir + path.sep)) throw new Error("Bad path");
  if (process.env.STORAGE === "s3") return s3Get(safe);
  return readFile(full);
}

export function typeOf(name: string) {
  const ext = name.split(".").pop();
  for (const [t, e] of ALLOWED) if (e === ext) return t;
  return "application/octet-stream";
}

// ---- Small S3 client (AWS Signature V4), works with S3, R2, MinIO ----
function hmac(key: Buffer | string, s: string) {
  return createHmac("sha256", key).update(s).digest();
}
function sha(s: Buffer | string) {
  return createHash("sha256").update(s).digest("hex");
}

async function s3Request(method: "PUT" | "GET", key: string, type?: string, data?: Buffer) {
  const endpoint = (process.env.S3_ENDPOINT || `https://s3.${process.env.S3_REGION}.amazonaws.com`).replace(/\/$/, "");
  const region = process.env.S3_REGION || "auto";
  const bucket = process.env.S3_BUCKET!;
  const url = new URL(`${endpoint}/${bucket}/${key}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const payloadHash = sha(data ?? "");
  const hdrs: Record<string, string> = { host: url.host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (type) hdrs["content-type"] = type;
  const signed = Object.keys(hdrs).sort();
  const canonical = [
    method,
    url.pathname,
    "",
    ...signed.map((k) => `${k}:${hdrs[k]}`),
    "",
    signed.join(";"),
    payloadHash,
  ].join("\n");
  const scope = `${date}/${region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha(canonical)].join("\n");
  const kDate = hmac("AWS4" + process.env.S3_SECRET_KEY, date);
  const sig = createHmac("sha256", hmac(hmac(hmac(kDate, region), "s3"), "aws4_request"))
    .update(toSign)
    .digest("hex");
  hdrs.authorization = `AWS4-HMAC-SHA256 Credential=${process.env.S3_ACCESS_KEY}/${scope}, SignedHeaders=${signed.join(";")}, Signature=${sig}`;
  delete hdrs.host;
  const res = await fetch(url, { method, headers: hdrs, body: data ? new Uint8Array(data) : undefined });
  if (!res.ok) throw new Error(`Cloud storage error ${res.status}`);
  return res;
}

async function s3Put(key: string, type: string, data: Buffer) {
  await s3Request("PUT", key, type, data);
}
async function s3Get(key: string) {
  const r = await s3Request("GET", key);
  return Buffer.from(await r.arrayBuffer());
}
