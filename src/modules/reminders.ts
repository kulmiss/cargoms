// "Your item still waits for you." One SMS or WhatsApp for each item, only when the owner turned it on
// (Settings > Rules). Off at first, because each message costs money.
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { isOn } from "@/lib/features";
import { inLines } from "@/lib/lines";
import { notifyReminder } from "@/modules/messages/notify";
import type { Prisma } from "@prisma/client";

/** Nobody wants an SMS at night: only from 8:00 to 20:00, in the time of the pickup branch. */
export const isDaytime = (timeZone: string, at = new Date()) => {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(at));
  return h >= 8 && h < 20;
};

/** Items that wait and got no reminder yet. An item the owner already decided about is left alone. */
const waiting = { status: "READY", remindedAt: null, decision: null } satisfies Prisma.ShipmentWhereInput;

export async function sendReminders(now = new Date()) {
  const { reminderDays } = await getSettings();
  if (!reminderDays || !(await isOn("messages"))) return 0;
  const items = await db.shipment.findMany({
    where: { ...waiting, readyAt: { lt: new Date(now.getTime() - reminderDays * 864e5) } },
    orderBy: { readyAt: "asc" },
    take: 200,
    select: { id: true, destBranch: { select: { city: { select: { country: { select: { timeZone: true } } } } } } },
  });
  let sent = 0;
  // Speed: 5 at a time, and no new ones after 40 seconds. Before, they went one by one, and with a slow Twilio
  // all other background jobs waited. An item that got no turn is taken by the next run (it is not marked yet).
  const daytime = items.filter((s) => isDaytime(s.destBranch.city.country.timeZone, now));
  await inLines(daytime, async (s) => {
    // Take the item first, so two runs at the same moment never send two messages.
    const took = await db.shipment.updateMany({ where: { id: s.id, ...waiting }, data: { remindedAt: now } });
    if (!took.count) return;
    await notifyReminder(s.id).catch((e) => console.error("reminder", e));
    sent++;
  });
  return sent;
}

/** How long the waiting items wait (whole days). Settings uses it to say how many messages will go out. */
export async function waitingDays(now = new Date()) {
  const rows = await db.shipment.findMany({ where: waiting, select: { readyAt: true } });
  return rows.map((r) => (r.readyAt ? Math.floor((now.getTime() - r.readyAt.getTime()) / 864e5) : 0));
}
