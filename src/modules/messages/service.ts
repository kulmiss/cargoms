import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { addAlert } from "@/lib/alerts";
import { twilioSend, twilioReady, channelsReady } from "./twilio";

// How messages work:
// 1. A message is saved in the list with status WAITING.
// 2. We try WhatsApp first. If WhatsApp fails, we try SMS.
// 3. If both fail, we try again later (up to 3 times), then alert the branch.
// If the "messages" feature is OFF, messages are saved with status OFF and nothing is sent.

export const MAX_TRIES = 3;
const RETRY_MINUTES = [2, 10, 30];

type Kind = "SAVED_SENDER" | "SAVED_RECEIVER" | "READY" | "PICKED_UP" | "RESET_CODE" | "TEST";

function callbackUrl() {
  const base = process.env.APP_URL;
  return base && base.startsWith("https://") ? `${base.replace(/\/$/, "")}/api/v1/messages/status` : undefined;
}

/** Put a message in the list. It is sent in the background, right away. */
export async function queueMessage(m: { to: string; body: string; kind: Kind; shipmentId?: string; branchId?: string | null }) {
  const on = await isOn("messages");
  const row = await db.messageLog.create({
    data: { to: m.to, body: m.body.slice(0, 480), kind: m.kind, shipmentId: m.shipmentId, branchId: m.branchId ?? null, status: on ? "WAITING" : "OFF", error: on ? null : "Messages are turned off." },
  });
  if (on) void trySend(row.id).catch((e) => console.error("message send", e));
  return row;
}

/** Send now and wait (used for password codes). SMS only when smsOnly. */
export async function sendNow(m: { to: string; body: string; kind: Kind; smsOnly?: boolean; branchId?: string | null }) {
  if (!(await isOn("messages")) || !twilioReady()) return false;
  const row = await db.messageLog.create({ data: { to: m.to, body: m.body, kind: m.kind, branchId: m.branchId ?? null } });
  return trySend(row.id, m.smsOnly);
}

export async function trySend(id: string, smsOnly = false): Promise<boolean> {
  // Take the message (so two workers never send the same one).
  const took = await db.messageLog.updateMany({ where: { id, status: { in: ["WAITING", "FAILED"] } }, data: { status: "SENDING", tries: { increment: 1 } } });
  if (!took.count) return false;
  const m = await db.messageLog.findUniqueOrThrow({ where: { id } });
  if (!twilioReady()) {
    await db.messageLog.update({ where: { id }, data: { status: "OFF", error: "Twilio is not set up yet." } });
    return false;
  }
  const ready = channelsReady();
  const order: ("WHATSAPP" | "SMS")[] = smsOnly ? ["SMS"] : (["WHATSAPP", "SMS"] as const).filter((c) => ready[c]);
  const errors: string[] = [];
  for (const ch of order) {
    const r = await twilioSend(ch, m.to, m.body, callbackUrl());
    if (r.ok) {
      const s = await getSettings();
      await db.messageLog.update({
        where: { id },
        data: { status: "SENT", channel: ch, providerId: r.sid, sentAt: new Date(), error: errors.join(" | ") || null, cost: r.price ?? s.messageCost[ch] ?? null, costCurrency: r.priceUnit ?? "USD" },
      });
      return true;
    }
    errors.push(`${ch}: ${r.error}`);
  }
  const giveUp = m.tries >= MAX_TRIES;
  await db.messageLog.update({
    where: { id },
    data: { status: "FAILED", error: errors.join(" | ").slice(0, 500), nextTryAt: new Date(Date.now() + (RETRY_MINUTES[m.tries - 1] ?? 60) * 60_000) },
  });
  if (giveUp && m.kind !== "RESET_CODE") {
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
  return false;
}

/** Called every minute: try again the messages that failed. */
export async function retryDue() {
  if (!(await isOn("messages")) || !twilioReady()) return 0;
  const due = await db.messageLog.findMany({ where: { status: "FAILED", tries: { lt: MAX_TRIES }, nextTryAt: { lte: new Date() } }, take: 50, select: { id: true } });
  // Messages stuck in WAITING (for example after a restart)
  const stuck = await db.messageLog.findMany({ where: { status: { in: ["WAITING", "SENDING"] }, createdAt: { lt: new Date(Date.now() - 2 * 60_000) } }, take: 50, select: { id: true } });
  if (stuck.length) await db.messageLog.updateMany({ where: { id: { in: stuck.map((s) => s.id) }, status: "SENDING" }, data: { status: "WAITING" } });
  for (const m of [...due, ...stuck]) await trySend(m.id);
  return due.length + stuck.length;
}

/** Fill in a message text, e.g. "Your item {code}" -> "Your item ADD-48213" */
export function fillText(t: string, v: Record<string, string>) {
  return t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "").replace(/\s+/g, " ").trim();
}
