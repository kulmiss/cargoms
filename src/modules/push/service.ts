// Alerts on the phones of drivers, also when the app is closed. They go through Firebase (a free service of Google).
// FCM_API_URL is only for tests (a fake Google). Leave it empty in real use.
import { createSign } from "crypto";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getFirebase, type FirebaseKey } from "./config";

const tokenUrl = () => `${process.env.FCM_API_URL || "https://oauth2.googleapis.com"}/token`;
const sendUrl = (project: string) =>
  `${process.env.FCM_API_URL || "https://fcm.googleapis.com"}/v1/projects/${project}/messages:send`;

// Google gives a pass that works for 1 hour. One is enough for all alerts of that time.
const g = globalThis as unknown as { __cargomsFcm?: { email: string; pass: string; until: number } };

/** Asks Google for a pass with our key. */
async function getPass(key: FirebaseKey): Promise<{ pass: string } | { wrong: boolean }> {
  const old = g.__cargomsFcm;
  if (old && old.email === key.client_email && old.until > Date.now()) return { pass: old.pass };
  const now = Math.floor(Date.now() / 1000);
  const part = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
  const text = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  let signed: string;
  try {
    signed = createSign("RSA-SHA256").update(text).sign(key.private_key, "base64url");
  } catch {
    return { wrong: true }; // the key is cut off or damaged
  }
  try {
    const res = await fetch(tokenUrl(), {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${text}.${signed}`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { wrong: res.status === 400 || res.status === 401 };
    const data = (await res.json()) as { access_token: string; expires_in: number };
    g.__cargomsFcm = {
      email: key.client_email,
      pass: data.access_token,
      until: Date.now() + (data.expires_in - 120) * 1000,
    };
    return { pass: data.access_token };
  } catch {
    return { wrong: false };
  }
}

/** Does Google know this key? "unknown" = Google could not be reached, so we cannot say. */
export async function checkFirebaseKey(key: FirebaseKey): Promise<"ok" | "wrong" | "unknown"> {
  delete g.__cargomsFcm;
  const r = await getPass(key);
  return "pass" in r ? "ok" : r.wrong ? "wrong" : "unknown";
}

/** Shows an alert on every phone where this driver is logged in. Never throws: the alert in the app is there anyway. */
export async function pushToDriver(userId: string, title: string, body: string) {
  try {
    const { key } = await getFirebase();
    if (!key || !(await isOn("driver_app"))) return;
    const phones = await db.session.findMany({
      where: { userId, app: true, pushId: { not: null } },
      select: { id: true, pushId: true },
    });
    if (!phones.length) return;
    const r = await getPass(key);
    if (!("pass" in r)) return console.error("Phone alert failed: no pass from Google.");
    await Promise.all(phones.map((p) => sendOne(key.project_id, r.pass, p.id, p.pushId!, title, body)));
  } catch (e) {
    console.error("Phone alert failed", e);
  }
}

async function sendOne(project: string, pass: string, sessionId: string, phoneId: string, title: string, body: string) {
  const res = await fetch(sendUrl(project), {
    method: "POST",
    headers: { authorization: `Bearer ${pass}`, "content-type": "application/json" },
    body: JSON.stringify({
      message: {
        fid: phoneId,
        notification: { title, body },
        // HIGH = also when the phone sleeps. "trips" = the loud channel that the app makes. After 1 day it is old news.
        android: { priority: "HIGH", ttl: "86400s", notification: { channel_id: "trips", sound: "default" } },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return;
  if (res.status === 401) delete g.__cargomsFcm;
  // 404 = the app was deleted from this phone. Do not send there again.
  if (res.status === 404)
    await db.session.updateMany({ where: { id: sessionId, pushId: phoneId }, data: { pushId: null } });
  else console.error("Phone alert failed: Google answered", res.status);
}
