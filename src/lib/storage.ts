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

export async function readLocalFile(name: string) {
  const safe = path.normalize(name).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = path.join(/*turbopackIgnore: true*/ uploadDir(), safe);
  if (!full.startsWith(uploadDir())) throw new Error("Bad path");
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
  const canonical = [method, url.pathname, "", ...signed.map((k) => `${k}:${hdrs[k]}`), "", signed.join(";"), payloadHash].join("\n");
  const scope = `${date}/${region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha(canonical)].join("\n");
  const kDate = hmac("AWS4" + process.env.S3_SECRET_KEY, date);
  const sig = createHmac("sha256", hmac(hmac(hmac(kDate, region), "s3"), "aws4_request")).update(toSign).digest("hex");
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
