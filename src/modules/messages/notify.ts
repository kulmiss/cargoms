import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getSettings, type Settings } from "@/lib/settings";
import { queueMessage, fillText } from "./service";

// The 3 customer messages:
// 1. Saved -> sender and receiver   2. Ready -> receiver   3. Picked up -> sender
// And two that do not come every time: the item goes back -> sender, and a pick up reminder -> receiver (off at first).

export function trackLink(code: string) {
  const base = (process.env.APP_URL || "").replace(/\/$/, "");
  return `${base}/t/${code}`;
}

async function load(shipmentId: string) {
  return db.shipment.findUniqueOrThrow({
    where: { id: shipmentId },
    include: { sender: true, receiver: true, destBranch: true },
  });
}

/** The words of a message about this item. */
async function words(s: { code: string; destBranch: { name: string; phone: string } }) {
  const [st, tracking] = await Promise.all([getSettings(), isOn("tracking")]);
  const v = {
    company: st.branding.name,
    code: s.code,
    branch: s.destBranch.name,
    link: trackLink(s.code),
    phone: s.destBranch.phone,
  };
  return (pick: (t: typeof st.messageTexts) => string) => {
    const text = pick(st.messageTexts);
    return fillText(tracking ? text : withoutLink(text), v);
  };
}

/** Tracking is turned off: the link would open "Tracking is not open now", so its sentence goes away. */
export function withoutLink(text: string) {
  const all = text.split(/(?<=[.!?])\s+/);
  const rest = all.filter((x) => !x.includes("{link}"));
  return rest.join(" ").includes("{code}") ? rest.join(" ") : text.replace(/\S+:\s*\{link\}|\{link\}/g, "");
}

export async function notifySaved(shipmentId: string) {
  const s = await load(shipmentId);
  const say = await words(s);
  await queueMessage({
    to: s.sender.phone,
    body: say((t) => t.savedSender),
    kind: "SAVED_SENDER",
    shipmentId: s.id,
    branchId: s.originBranchId,
  });
  if (s.receiver.phone !== s.sender.phone) await tellReceiver(s);
}

/** "An item is coming to you." Also when the receiver's phone was changed: the first message went to the old phone. */
export const notifyReceiverSaved = async (shipmentId: string) => tellReceiver(await load(shipmentId));

async function tellReceiver(s: Awaited<ReturnType<typeof load>>) {
  const say = await words(s);
  await queueMessage({
    to: s.receiver.phone,
    body: say((t) => t.savedReceiver),
    kind: "SAVED_RECEIVER",
    shipmentId: s.id,
    branchId: s.originBranchId,
  });
}

export async function notifyReady(shipmentId: string) {
  const s = await load(shipmentId);
  const say = await words(s);
  await queueMessage({
    to: s.receiver.phone,
    body: say((t) => t.ready),
    kind: "READY",
    shipmentId: s.id,
    branchId: s.destBranchId,
  });
}

export async function notifyPickedUp(shipmentId: string) {
  const s = await load(shipmentId);
  const say = await words(s);
  await queueMessage({
    to: s.sender.phone,
    body: say((t) => t.pickedUp),
    kind: "PICKED_UP",
    shipmentId: s.id,
    branchId: s.destBranchId,
  });
}

/** One message about an item, in the words from Settings. For the two messages below. */
async function send(shipmentId: string, text: "returned" | "reminder", kind: "RETURN" | "REMINDER") {
  const s = await load(shipmentId);
  const say = await words(s);
  await queueMessage({
    to: s.receiver.phone,
    body: say((t) => t[text]),
    kind,
    shipmentId: s.id,
    branchId: s.destBranchId,
  });
}

/** The item goes back. shipmentId = the trip back (its receiver is the person who sent the item). */
export const notifyReturn = (shipmentId: string) => send(shipmentId, "returned", "RETURN");

/** "Your item still waits for you." Only when the owner turned reminders on. */
export const notifyReminder = (shipmentId: string) => send(shipmentId, "reminder", "REMINDER");

/** Who gets a message again: the phone that is on the item NOW. A wrong receiver phone may be fixed since then. */
export function phoneNow(m: { to: string; kind: string; shipment: { receiver: { phone: string } } | null }) {
  const toReceiver = ["SAVED_RECEIVER", "READY", "REMINDER", "RETURN"].includes(m.kind);
  return toReceiver && m.shipment ? m.shipment.receiver.phone : m.to;
}

/** Which text in Settings belongs to which kind of message. */
const TEXT_OF: Record<string, keyof Settings["messageTexts"]> = {
  SAVED_SENDER: "savedSender",
  SAVED_RECEIVER: "savedReceiver",
  READY: "ready",
  PICKED_UP: "pickedUp",
  RETURN: "returned",
  REMINDER: "reminder",
};

/** Send one of the messages again (Resend button). */
export async function resend(messageId: string) {
  const m = await db.messageLog.findUniqueOrThrow({
    where: { id: messageId },
    include: { shipment: { include: { receiver: true, destBranch: true } } },
  });
  // The words of NOW. Before, the old text went out again, also with the old pickup branch.
  const text = Object.hasOwn(TEXT_OF, m.kind) ? TEXT_OF[m.kind] : undefined;
  const body = m.shipment && text ? (await words(m.shipment))((t) => t[text]) : m.body;
  return queueMessage({
    to: phoneNow(m),
    body,
    kind: m.kind as never,
    shipmentId: m.shipmentId ?? undefined,
    branchId: m.branchId,
  });
}
