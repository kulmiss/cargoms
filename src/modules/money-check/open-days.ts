// Days with payments that nobody confirmed yet. Used by "To do now" on Home, and by the alert below.
import { db } from "@/lib/db";
import { addAlert } from "@/lib/alerts";
import { dayKey, formatDayKey, moveDay, tzOffsetMinutes } from "@/lib/dates";
import { isOn } from "@/lib/features";
import { many } from "@/lib/plural";
import { getSettings } from "@/lib/settings";
import { emailMoneyOpen } from "@/modules/email/alerts";
import { sendTelegram, telegramReady } from "@/modules/outside-alerts/telegram";

const MONEY_DAYS = 7; // older days are in "Past checks"
const LIST_DAYS = 60;
/** The alert waits until this hour of the next day (branch time), so a manager can confirm in the morning. */
export const MONEY_ALERT_HOUR = 10;

export const localHour = (timeZone: string, now: Date) =>
  new Date(now.getTime() + tzOffsetMinutes(timeZone, now) * 60_000).getUTCHours();

/** Days with payments and no confirmed money check, from this day on, the oldest first. No branchId = all branches. */
async function openDays(first: string, branchId?: string) {
  const [paid, done] = await Promise.all([
    db.payment.groupBy({ by: ["branchId", "dayKey"], where: { branchId, dayKey: { gte: first } }, _count: true }),
    db.moneyCheck.findMany({
      where: { branchId, dayKey: { gte: first }, status: "CONFIRMED" },
      select: { branchId: true, dayKey: true },
    }),
  ]);
  const closed = new Set(done.map((d) => `${d.branchId}|${d.dayKey}`));
  return paid
    .filter((p) => !closed.has(`${p.branchId}|${p.dayKey}`))
    .map((p) => ({ branchId: p.branchId, day: p.dayKey, payments: p._count }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

const daysAgo = (n: number, timeZone: string, now: Date) => moveDay(dayKey(now, timeZone), -n);

/** One branch: the open days of the last 7 days and today. */
export async function openMoneyDays(branchId: string, timeZone: string, now: Date) {
  return { today: dayKey(now, timeZone), open: await openDays(daysAgo(MONEY_DAYS, timeZone, now), branchId) };
}

/** For "Past checks": every past day of the last 60 days that is not confirmed, the newest first. */
export async function notConfirmed(branchId?: string, now = new Date()) {
  const branches = await db.branch.findMany({
    where: { id: branchId },
    select: { id: true, name: true, city: { select: { country: { select: { timeZone: true } } } } },
  });
  const info = new Map(
    branches.map((b) => [b.id, { name: b.name, today: dayKey(now, b.city.country.timeZone) }] as const),
  );
  return (await openDays(daysAgo(LIST_DAYS, "UTC", now), branchId)).reverse().flatMap((o) => {
    const b = info.get(o.branchId);
    return b && o.day < b.today ? [{ ...o, branchName: b.name }] : [];
  });
}

/**
 * A branch did not confirm the money of a past day. The branch gets an alert, and who sees all branches gets one
 * alert with all these branches in it (also on Telegram, when that is on). At most one time a day for each branch.
 */
export async function moneyCheckAlerts(now = new Date()) {
  if (!(await isOn("money_check"))) return "off";
  const settings = await getSettings();
  const branches = await db.branch.findMany({
    select: { id: true, name: true, city: { select: { country: { select: { timeZone: true } } } } },
    orderBy: { name: "asc" },
  });
  const late: { id: string; name: string; days: string[] }[] = [];
  for (const b of branches) {
    const tz = b.city.country.timeZone;
    if (localHour(tz, now) < MONEY_ALERT_HOUR) continue;
    const { today, open } = await openMoneyDays(b.id, tz, now);
    const days = open.map((o) => o.day).filter((d) => d < today);
    if (!days.length) continue;
    const isNew = await addAlert({
      type: "money_open",
      level: "warn",
      branchId: b.id,
      permission: "moneycheck.do",
      key: `money_open:${b.id}:${today}`,
      onceHours: 48,
      title: `${b.name}: the money of ${many(days.length, "day")} is not confirmed`,
      body: `${days.map((d) => formatDayKey(d, settings.calendar)).join(", ")}. Please count the money and press Confirm.`,
      link: `/money-check?branchId=${b.id}&day=${days[0]}`,
    });
    if (isNew) late.push({ id: b.id, name: b.name, days });
  }
  if (!late.length) return "nothing new";
  const title =
    late.length === 1
      ? `${late[0].name} did not confirm its money`
      : `${late.length} branches did not confirm their money`;
  const text = `${late
    .slice(0, 8)
    .map((x) => `${x.name} (${x.days.map((d) => formatDayKey(d, settings.calendar)).join(", ")})`)
    .join("; ")}${late.length > 8 ? ` and ${many(late.length - 8, "more branch", "more branches")}` : ""}.`;
  await addAlert({
    type: "money_open",
    level: "warn",
    permission: "watchdog.view",
    title,
    body: text,
    link: `/money-check?branchId=${late[0].id}&day=${late[0].days[0]}`,
  });
  if (settings.watchOnTelegram && (await telegramReady()))
    await sendTelegram(`🔔 ${settings.branding.name}: ${title}\n${text}`);
  emailMoneyOpen(late, dayKey(now, "UTC"));
  return `${late.length} not confirmed`;
}
