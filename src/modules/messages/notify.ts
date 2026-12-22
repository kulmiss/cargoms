import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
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

export async function notifySaved(shipmentId: string) {
  const s = await load(shipmentId);
  const st = await getSettings();
  const v = {
    company: st.branding.name,
    code: s.code,
    branch: s.destBranch.name,
    link: trackLink(s.code),
    phone: s.destBranch.phone,
  };
  await queueMessage({
    to: s.sender.phone,
    body: fillText(st.messageTexts.savedSender, v),
    kind: "SAVED_SENDER",
    shipmentId: s.id,
    branchId: s.originBranchId,
  });
  if (s.receiver.phone !== s.sender.phone) {
    await queueMessage({
      to: s.receiver.phone,
      body: fillText(st.messageTexts.savedReceiver, v),
      kind: "SAVED_RECEIVER",
      shipmentId: s.id,
      branchId: s.originBranchId,
    });
  }
}

export async function notifyReady(shipmentId: string) {
  const s = await load(shipmentId);
  const st = await getSettings();
  const v = {
    company: st.branding.name,
    code: s.code,
    branch: s.destBranch.name,
    link: trackLink(s.code),
    phone: s.destBranch.phone,
  };
  await queueMessage({
    to: s.receiver.phone,
    body: fillText(st.messageTexts.ready, v),
    kind: "READY",
    shipmentId: s.id,
    branchId: s.destBranchId,
  });
}

export async function notifyPickedUp(shipmentId: string) {
  const s = await load(shipmentId);
  const st = await getSettings();
  const v = {
    company: st.branding.name,
    code: s.code,
    branch: s.destBranch.name,
    link: trackLink(s.code),
    phone: s.destBranch.phone,
  };
  await queueMessage({
    to: s.sender.phone,
    body: fillText(st.messageTexts.pickedUp, v),
    kind: "PICKED_UP",
    shipmentId: s.id,
    branchId: s.destBranchId,
  });
}

/** One message about an item, in the words from Settings. For the two messages below. */
async function send(shipmentId: string, text: "returned" | "reminder", kind: "RETURN" | "REMINDER") {
  const s = await load(shipmentId);
  const st = await getSettings();
  const v = {
    company: st.branding.name,
    code: s.code,
    branch: s.destBranch.name,
    link: trackLink(s.code),
    phone: s.destBranch.phone,
  };
  await queueMessage({
    to: s.receiver.phone,
    body: fillText(st.messageTexts[text], v),
    kind,
    shipmentId: s.id,
    branchId: s.destBranchId,
  });
}

/** The item goes back. shipmentId = the trip back (its receiver is the person who sent the item). */
export const notifyReturn = (shipmentId: string) => send(shipmentId, "returned", "RETURN");

/** "Your item still waits for you." Only when the owner turned reminders on. */
export const notifyReminder = (shipmentId: string) => send(shipmentId, "reminder", "REMINDER");

/** Send one of the messages again (Resend button). */
export async function resend(messageId: string) {
  const m = await db.messageLog.findUniqueOrThrow({ where: { id: messageId } });
  return queueMessage({
    to: m.to,
    body: m.body,
    kind: m.kind as never,
    shipmentId: m.shipmentId ?? undefined,
    branchId: m.branchId,
  });
}
