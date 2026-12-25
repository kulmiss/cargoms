// The day in one message, on the owner's phone (Telegram, free). Off at first: Settings > Rules.
import { db } from "@/lib/db";
import { dayKey, formatDayKey, startOfLocalDay } from "@/lib/dates";
import { isOn } from "@/lib/features";
import { formatMoney, round2, toNum } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { sendTelegram, telegramReady } from "./telegram";

/** The main office is in Ethiopia: "today" and the hour are in this time. */
export const SUMMARY_TZ = "Africa/Addis_Ababa";
const SENT_KEY = "_dailySummarySent"; // a row in the Setting table (not shown in Settings): the last day we sent

export async function summaryText(now = new Date()) {
  const s = await getSettings();
  const day = dayKey(now, SUMMARY_TZ);
  const since = startOfLocalDay(SUMMARY_TZ, now);
  const outOn = await isOn("money_out");
  const [saved, ready, picked, waiting, late, asks, money, out] = await Promise.all([
    db.shipment.count({ where: { createdAt: { gte: since }, status: { not: "CANCELLED" }, returnOfId: null } }),
    db.shipment.count({ where: { readyAt: { gte: since } } }),
    db.shipment.count({ where: { pickedUpAt: { gte: since } } }),
    db.shipment.count({ where: { status: "READY" } }),
    db.shipment.count({ where: { status: "READY", notPickedUpAt: { not: null } } }),
    db.ownerRequest.count({ where: { status: "WAITING" } }),
    db.payment.groupBy({ by: ["currency"], where: { dayKey: day }, _sum: { amount: true } }),
    outOn
      ? db.moneyOut.groupBy({
          by: ["currency", "kind"],
          where: { dayKey: day, removedAt: null },
          _sum: { amount: true },
        })
      : [],
  ]);
  const list = (rows: { currency: string; _sum: { amount: unknown } }[]) =>
    rows
      .map((r) => ({ c: r.currency, n: round2(toNum(r._sum.amount as never)) }))
      .filter((r) => r.n !== 0)
      .sort((a, b) => a.c.localeCompare(b.c))
      .map((r) => formatMoney(r.n, r.c))
      .join(", ") || "0";
  return [
    `📊 ${s.branding.name}: today, ${formatDayKey(day, s.calendar)}`,
    `New items: ${saved}`,
    `Ready to pick up today: ${ready}`,
    `Picked up today: ${picked}`,
    `Money taken (refunds taken away): ${list(money)}`,
    ...(outOn
      ? [
          `Costs: ${list(out.filter((o) => o.kind === "COST"))}`,
          `Taken to the bank: ${list(out.filter((o) => o.kind === "BANK"))}`,
        ]
      : []),
    `Waiting at branches now: ${waiting}${late ? ` (${late} for too long)` : ""}`,
    ...(asks ? [`Waiting for your yes or no: ${asks}`] : []),
    ...(process.env.APP_URL ? [process.env.APP_URL] : []),
  ].join("\n");
}

/** The job. It looks every 5 minutes and sends one time a day, at the chosen hour or later. */
export async function dailySummary(now = new Date()) {
  const { dailySummary: d } = await getSettings();
  if (!d.on) return "off";
  if (!(await telegramReady())) return "Telegram is not set up";
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: SUMMARY_TZ, hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  if (hour < d.hour) return "not yet";
  const day = dayKey(now, SUMMARY_TZ);
  const text = await summaryText(now);
  // Take the day first (in one step), so two runs or two servers never send it two times.
  const took = await db.$executeRaw`
    INSERT INTO "Setting" (key, value, "updatedAt") VALUES (${SENT_KEY}, to_jsonb(${day}::text), now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = now() WHERE "Setting".value <> EXCLUDED.value`;
  if (!took) return "already sent today";
  const r = await sendTelegram(text);
  // Nobody got it (no internet, Telegram down): give the day back, so the next run tries again.
  // If one person got it, we do not try again: that person would get it many times.
  if (!r.sent) await db.$executeRaw`DELETE FROM "Setting" WHERE key = ${SENT_KEY} AND value = to_jsonb(${day}::text)`;
  return r.ok ? "sent" : `not sent: ${r.error}`;
}
