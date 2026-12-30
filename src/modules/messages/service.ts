import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { addAlert } from "@/lib/alerts";
import { inLines } from "@/lib/lines";
import { twilioSend, twilioReady, channelsReady } from "./twilio";
import { getTwilioConfig, isTemplateKind } from "./twilio-config";

// How messages work:
// 1. A message is saved in the list with status WAITING.
// 2. We try WhatsApp first. If WhatsApp fails, we try SMS.
// 3. If both fail, we try again after 2, 10 and 30 minutes, then alert the branch.
// If the "messages" feature is OFF, messages are saved with status OFF and nothing is sent.

const RETRY_MINUTES = [2, 10, 30];
/** The first try, and 3 more. Before, it was 3 in all: the last one (after 30 minutes) never came. */
export const MAX_TRIES = 1 + RETRY_MINUTES.length;
/** Twilio says: this can never work (a wrong number, the person stopped our messages, no WhatsApp on this phone).
 *  Then trying again does not help, and the branch is told at once. */
const NEVER = new Set([21211, 21614, 21610, 63003, 63024]);
/** Sent one time only, never again later: a password code must not go by WhatsApp, or come after it stopped working
 *  (15 minutes). The person presses "Send the code again". */
const ONE_TRY = ["RESET_CODE"];

type Kind = "SAVED_SENDER" | "SAVED_RECEIVER" | "READY" | "PICKED_UP" | "RETURN" | "REMINDER" | "RESET_CODE" | "TEST";

function callbackUrl() {
  const base = process.env.APP_URL;
  return base && base.startsWith("https://") ? `${base.replace(/\/$/, "")}/api/v1/messages/status` : undefined;
}

/** Put a message in the list. It is sent in the background, right away. */
export async function queueMessage(m: {
  to: string;
  body: string;
  kind: Kind;
  shipmentId?: string;
  branchId?: string | null;
}) {
  const on = await isOn("messages");
  const row = await db.messageLog.create({
    data: {
      to: m.to,
      // A cut in the middle of an emoji leaves half of it, and the database refuses that.
      body: m.body.slice(0, 480).toWellFormed(),
      kind: m.kind,
      shipmentId: m.shipmentId,
      branchId: m.branchId ?? null,
      status: on ? "WAITING" : "OFF",
      error: on ? null : "Messages are turned off.",
    },
  });
  if (on) void trySend(row.id).catch((e) => console.error("message send", e));
  return row;
}

/** Send now and wait (used for password codes). SMS only when smsOnly. */
export async function sendNow(m: {
  to: string;
  body: string;
  kind: Kind;
  smsOnly?: boolean;
  branchId?: string | null;
}) {
  if (!(await isOn("messages")) || !(await twilioReady())) return false;
  const row = await db.messageLog.create({
    data: { to: m.to, body: m.body, kind: m.kind, branchId: m.branchId ?? null },
  });
  return trySend(row.id, m.smsOnly);
}

export async function trySend(id: string, smsOnly = false): Promise<boolean> {
  // Take the message (so two workers never send the same one).
  const took = await db.messageLog.updateMany({
    where: { id, status: { in: ["WAITING", "FAILED"] } },
    data: { status: "SENDING", tries: { increment: 1 }, sendingAt: new Date() },
  });
  if (!took.count) return false;
  const m = await db.messageLog.findUniqueOrThrow({ where: { id } });
  if (!(await twilioReady())) {
    await db.messageLog.update({ where: { id }, data: { status: "OFF", error: "Twilio is not set up yet." } });
    return false;
  }
  const ready = await channelsReady();
  const order: ("WHATSAPP" | "SMS")[] = smsOnly ? ["SMS"] : (["WHATSAPP", "SMS"] as const).filter((c) => ready[c]);
  const errors: string[] = [];
  let hopeless = true;
  for (const ch of order) {
    const r = await twilioSend(ch, m.to, m.body, callbackUrl(), await templateFor(m));
    if (r.ok) {
      const s = await getSettings();
      await db.messageLog.update({
        where: { id },
        data: {
          status: "SENT",
          channel: ch,
          providerId: r.sid,
          sentAt: new Date(),
          error: errors.join(" | ") || null,
          cost: r.price ?? s.messageCost[ch] ?? null,
          costCurrency: r.priceUnit ?? "USD",
        },
      });
      return true;
    }
    errors.push(`${ch}: ${r.error}`);
    hopeless &&= !!r.code && NEVER.has(r.code);
  }
  const tries = errors.length && hopeless ? MAX_TRIES : m.tries;
  await db.messageLog.update({
    where: { id },
    data: {
      status: "FAILED",
      tries,
      error: errors.join(" | ").slice(0, 500).toWellFormed(),
      nextTryAt: new Date(Date.now() + (RETRY_MINUTES[m.tries - 1] ?? 60) * 60_000),
    },
  });
  if (tries >= MAX_TRIES) await tellNotSent(m);
  return false;
}

/** All tries are used: a worker must call the customer. */
async function tellNotSent(m: { to: string; kind: string; shipmentId: string | null; branchId: string | null }) {
  if (ONE_TRY.includes(m.kind)) return;
  await addAlert({
    type: "message_failed",
    level: "warn",
    title: "A message could not be sent",
    body: `To ${m.to}. Please call the customer or press Resend.`,
    link: m.shipmentId ? `/shipments?open=${m.shipmentId}` : "/messages",
    branchId: m.branchId,
    permission: "messages.resend",
  });
}

async function templateFor(m: { kind: string; shipmentId: string | null }) {
  if (!m.shipmentId || !isTemplateKind(m.kind)) return undefined;
  // No template for this message, or WhatsApp is not used: it goes out as plain text, and nothing must be read.
  if (!(await getTwilioConfig()).templates[m.kind]) return undefined;
  const s = await db.shipment.findUnique({
    where: { id: m.shipmentId },
    select: { code: true, destBranch: { select: { name: true } } },
  });
  if (!s) return undefined;
  const st = await getSettings();
  const base = (process.env.APP_URL || "").replace(/\/$/, "");
  return {
    kind: m.kind,
    vars: { code: s.code, branch: s.destBranch.name, link: `${base}/t/${s.code}`, company: st.branding.name },
  };
}

/** Twilio tells us later if a WhatsApp message failed. Then we send it by SMS. */
export async function onStatus(providerId: string, status: string, errorCode?: string) {
  if (status !== "failed" && status !== "undelivered") return;
  let m = await db.messageLog.findFirst({ where: { providerId } });
  // Twilio can be faster than our own "it is sent" line in the database. It tells a thing only once, so look again.
  for (const wait of [500, 2000]) {
    if (m) break;
    await new Promise((r) => setTimeout(r, wait));
    m = await db.messageLog.findFirst({ where: { providerId } });
  }
  if (!m) return;
  if (m.status === "SENT") {
    const err = `${m.channel}: ${status}${errorCode ? ` (error ${errorCode})` : ""}`;
    const bySms = m.channel === "WHATSAPP" && (await channelsReady()).SMS;
    // Twilio can tell the same thing two times at the same moment. Only the first one counts, else two SMS go out.
    const { count } = await db.messageLog.updateMany({
      where: { id: m.id, status: "SENT", providerId },
      data: {
        status: "FAILED",
        error: err,
        ...(bySms ? { tries: Math.max(0, m.tries - 1) } : { nextTryAt: new Date(Date.now() + 10 * 60_000) }),
      },
    });
    if (!count) return;
    if (bySms) await tryAgain(m.id, true);
    else {
      // It was the last try. Before, nobody was told: the message looked sent, and then only failed in the list.
      if (m.tries >= MAX_TRIES) await tellNotSent(m);
    }
  }
}

/** Why this message must not be sent any more (null = send it). Asked before each new try, not before the first one. */
async function outOfDate(m: { id: string; kind: string; shipmentId: string | null; createdAt: Date }) {
  if (!m.shipmentId) return null;
  // The pickup branch or the phone changed, or a worker pressed "Send again": only the newest one goes out.
  const newer = await db.messageLog.findFirst({
    where: { shipmentId: m.shipmentId, kind: m.kind, id: { not: m.id }, createdAt: { gt: m.createdAt } },
    select: { id: true },
  });
  if (newer) return "Not sent: there is a newer message.";
  if (m.kind === "PICKED_UP") return null;
  const s = await db.shipment.findUnique({ where: { id: m.shipmentId }, select: { status: true } });
  if (!s) return null;
  if (s.status === "CANCELLED") return "Not sent: the item was cancelled.";
  if (s.status === "RETURNED") return "Not sent: the item goes back to the sender.";
  if (s.status === "PICKED_UP") return "Not sent: the item was already picked up.";
  return null;
}

/** Send it again, but not when it is wrong by now, like "Your item is ready" for an item that was picked up. */
async function tryAgain(id: string, smsOnly = false) {
  const m = await db.messageLog.findUnique({ where: { id } });
  const why = m && (await outOfDate(m));
  if (!why) return trySend(id, smsOnly);
  await db.messageLog.updateMany({
    where: { id, status: { in: ["WAITING", "FAILED"] } },
    data: { status: "OFF", error: why },
  });
  return false;
}

/** Called every minute: try again the messages that failed. */
export async function retryDue() {
  if (!(await isOn("messages")) || !(await twilioReady())) return 0;
  const due = await db.messageLog.findMany({
    where: { status: "FAILED", kind: { notIn: ONE_TRY }, tries: { lt: MAX_TRIES }, nextTryAt: { lte: new Date() } },
    // Speed: oldest first, by the (status, nextTryAt) index. Without an order the database read every message
    // one by one (about 1 second with 370,000 messages), every minute.
    orderBy: { nextTryAt: "asc" },
    take: 50,
    select: { id: true },
  });
  // Messages stuck in WAITING or SENDING (for example after a restart).
  // SENDING counts as stuck only when its try STARTED more than 2 minutes ago. Before, the time the message was
  // MADE was used: a retry of an old message that was being sent right now was taken as "stuck" and sent twice.
  const old = new Date(Date.now() - 2 * 60_000);
  const stuckWhere = {
    OR: [
      { status: "WAITING", createdAt: { lt: old } },
      { status: "SENDING", OR: [{ sendingAt: { lt: old } }, { sendingAt: null, createdAt: { lt: old } }] },
    ],
  };
  await db.messageLog.updateMany({
    where: { AND: [stuckWhere, { kind: { in: ONE_TRY } }] },
    data: { status: "FAILED", error: "It was not sent in time." },
  });
  const stuck = await db.messageLog.findMany({ where: stuckWhere, take: 50, select: { id: true } });
  if (stuck.length)
    await db.messageLog.updateMany({
      where: { AND: [{ id: { in: stuck.map((s) => s.id) } }, stuckWhere, { status: "SENDING" }] },
      data: { status: "WAITING" },
    });
  // Speed: 5 at a time, and no new ones after 40 seconds (the next minute goes on). Before, they went one by one.
  // When Twilio was slow (up to 30 seconds for each message), this took up to 50 minutes, and all other
  // background jobs waited for it. Also the one that tells the owner that messages are not sent.
  return inLines([...due, ...stuck], (m) => tryAgain(m.id));
}

/** Fill in a message text, e.g. "Your item {code}" -> "Your item ADD-48213" */
export function fillText(t: string, v: Record<string, string>) {
  // Only the words we give are filled in. Other words (also {constructor}) become empty.
  return t
    .replace(/\{(\w+)\}/g, (_, k) => (Object.hasOwn(v, k) ? String(v[k] ?? "") : ""))
    .replace(/\s+/g, " ")
    .trim();
}
