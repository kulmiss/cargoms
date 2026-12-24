import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { formatDayKey } from "@/lib/dates";
import { getSettings } from "@/lib/settings";
import { addAlert } from "@/lib/alerts";
import { buildDay, checkDay, resolveBranch, totals } from "@/modules/money-check/service";

const Schema = z.object({
  branchId: z.string().optional(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(500, "The note is too long (500 letters max).").default(""),
});

// Confirm the branch total. After this the day is locked. Differences go to the owner and the Watchdog.
export const POST = route({ perm: "moneycheck.do", feature: "money_check" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const b = await resolveBranch(user, data.branchId);
  checkDay(data.day, b.city.country.timeZone);
  const { check, lines, paymentIds } = await buildDay(b.id, data.day);
  if (check?.status === "CONFIRMED") fail(400, "This day is already confirmed.");
  if (lines.some((l) => l.counted == null)) fail(400, "Please check the money of every worker first.");
  const t = totals(lines);
  const diffs = t.filter((x) => x.diff !== 0);
  // Make sure the row exists, then confirm it only if it is still open: two clicks (or two managers)
  // at the same moment confirm once (one log, one alert), and the first confirmed numbers stay.
  await db.moneyCheck.upsert({
    where: { branchId_dayKey: { branchId: b.id, dayKey: data.day } },
    create: { branchId: b.id, dayKey: data.day },
    update: {},
  });
  const won = await db.moneyCheck.updateMany({
    where: { branchId: b.id, dayKey: data.day, status: { not: "CONFIRMED" } },
    data: {
      lines: lines as never,
      totals: t as never,
      paymentIds,
      status: "CONFIRMED",
      hasDiff: diffs.length > 0,
      note: data.note,
      confirmedBy: user.name,
      confirmedAt: new Date(),
    },
  });
  if (!won.count) fail(400, "This day is already confirmed.");
  const confirmed = await db.moneyCheck.findUniqueOrThrow({
    where: { branchId_dayKey: { branchId: b.id, dayKey: data.day } },
  });
  await logActivity({
    user,
    action: "moneycheck.confirm",
    entity: "moneycheck",
    entityId: confirmed.id,
    summary: `Confirmed money for ${b.name}, ${data.day}${diffs.length ? " — WITH DIFFERENCES" : ""}`,
    after: { totals: t, note: data.note },
    branchId: b.id,
  });
  if (diffs.length) {
    const text = diffs.map((d) => `${d.typeName} ${d.currency}: ${d.diff > 0 ? "+" : ""}${d.diff}`).join(", ");
    await addAlert({
      type: "money_diff",
      level: "danger",
      title: `Money difference at ${b.name}`,
      body: `${formatDayKey(data.day, (await getSettings()).calendar)}: ${text}. ${data.note}`.trim(),
      link: `/money-check?branchId=${b.id}&day=${data.day}`,
      permission: "watchdog.view",
    });
  }
  return { ok: true, hasDiff: diffs.length > 0 };
});
