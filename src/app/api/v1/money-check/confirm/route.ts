import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { formatDayKey } from "@/lib/dates";
import { getSettings } from "@/lib/settings";
import { emailMoneyDiff } from "@/modules/email/alerts";
import { addAlert } from "@/lib/alerts";
import {
  buildDay,
  changeDay,
  checkDay,
  differences,
  resolveBranch,
  sameCounted,
  sameExpected,
  totals,
} from "@/modules/money-check/service";

const Schema = z.object({
  branchId: z.string().optional(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(500, "The note is too long (500 letters max).").optional(), // not sent = it did not change
  // The amounts on the manager's screen. The confirm stops if they are different now.
  seen: z
    .array(
      z.object({
        userId: z.string(),
        paymentTypeId: z.string(),
        currency: z.string(),
        expected: z.number(),
        counted: z.number().nullable().optional(),
      }),
    )
    .optional(),
});

// Confirm the branch total. After this the day is locked. Differences go to the owner and the Watchdog.
export const POST = route({ perm: "moneycheck.do", feature: "money_check" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const b = await resolveBranch(user, data.branchId);
  checkDay(data.day, b.city.country.timeZone);
  // One at a time: two clicks (or two managers) at the same moment confirm once (one log, one alert), and the first
  // confirmed numbers stay.
  const { confirmed, t, diffs } = await changeDay(b.id, data.day, async (tx) => {
    const { check, lines, paymentIds } = await buildDay(b.id, data.day, tx);
    if (check?.status === "CONFIRMED") fail(400, "This day is already confirmed.");
    if (lines.some((l) => l.counted == null)) fail(400, "Please check the money of every worker first.");
    // A worker took (or gave back) money while the manager was counting. Before, the day was locked with a false
    // difference, and the owner got a "Money difference" alert.
    if (data.seen && !sameExpected(data.seen, lines))
      fail(409, "The money changed while you were counting. Please check the new amounts, then confirm again.");
    // Another manager typed other numbers. Before, the day was locked with numbers that this manager never saw.
    if (data.seen && !sameCounted(data.seen, lines))
      fail(409, "Someone else changed the counted money. Please check the new amounts, then confirm again.");
    const t = totals(lines);
    const diffs = differences(lines);
    const confirmed = await tx.moneyCheck.update({
      where: { branchId_dayKey: { branchId: b.id, dayKey: data.day } },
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
    return { confirmed, t, diffs };
  });
  await logActivity({
    user,
    action: "moneycheck.confirm",
    entity: "moneycheck",
    entityId: confirmed.id,
    summary: `Confirmed money for ${b.name}, ${data.day}${diffs.length ? " — WITH DIFFERENCES" : ""}`,
    after: { totals: t, note: confirmed.note },
    branchId: b.id,
  });
  if (diffs.length) {
    await addAlert({
      type: "money_diff",
      level: "danger",
      title: `Money difference at ${b.name}`,
      body: `${formatDayKey(data.day, (await getSettings()).calendar)}: ${diffs.join(", ")}. ${confirmed.note}`.trim(),
      link: `/money-check?branchId=${b.id}&day=${data.day}`,
      permission: "watchdog.view",
    });
    emailMoneyDiff({
      branchId: b.id,
      branchName: b.name,
      day: data.day,
      diffs,
      note: confirmed.note,
      by: user.name,
    });
  }
  return { ok: true, hasDiff: diffs.length > 0 };
});
