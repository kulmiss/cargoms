import { z } from "zod";
import { MAX_MONEY } from "@/lib/limits";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { isOn } from "@/lib/features";
import { moneyOutOnDay } from "@/modules/money-out/service";
import {
  buildDay,
  checkDay,
  loyaltyOnDay,
  resolveBranch,
  today,
  totals,
  type Line,
} from "@/modules/money-check/service";

export const GET = route(
  { perm: ["moneycheck.do", "moneycheck.view"], feature: "money_check" },
  async ({ req, user }) => {
    const q = query(req);
    const b = await resolveBranch(user, q.get("branchId"));
    const day = checkDay(q.get("day") || today(b.city.country.timeZone), b.city.country.timeZone);
    const [{ check, lines, late }, loyalty, cashOut] = await Promise.all([
      buildDay(b.id, day),
      loyaltyOnDay(b.id, day, b.city.country.timeZone),
      isOn("money_out").then((on) => (on ? moneyOutOnDay(b.id, day, true) : [])),
    ]);
    return {
      branch: { id: b.id, name: b.name, timeZone: b.city.country.timeZone },
      day,
      today: today(b.city.country.timeZone),
      status: check?.status ?? "OPEN",
      check: check && { ...check, paymentIds: undefined }, // the ids are only for the server
      lines,
      totals: totals(lines),
      late,
      loyalty,
      cashOut, // cash that left the cash box this day (costs, bank). Only to show: it changes no line
    };
  },
);

const Schema = z.object({
  branchId: z.string().optional(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lines: z.array(
    z.object({
      userId: z.string(),
      paymentTypeId: z.string(),
      currency: z.string(),
      // A line can be a minus: money given back (a refund) by a worker who took less than that on this day.
      counted: z.number().min(-MAX_MONEY).max(MAX_MONEY).nullable(),
    }),
  ),
  note: z.string().max(500, "The note is too long (500 letters max).").default(""),
});

// Save the counted amounts (not confirmed yet).
export const PUT = route({ perm: "moneycheck.do", feature: "money_check" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const b = await resolveBranch(user, data.branchId);
  checkDay(data.day, b.city.country.timeZone);
  const { check, lines } = await buildDay(b.id, data.day);
  if (check?.status === "CONFIRMED") fail(400, "This day is confirmed and locked. It cannot be changed.");
  const counted = new Map(data.lines.map((l) => [`${l.userId}|${l.paymentTypeId}|${l.currency}`, l.counted]));
  const merged: Line[] = lines.map((l) => ({
    ...l,
    counted: counted.has(`${l.userId}|${l.paymentTypeId}|${l.currency}`)
      ? counted.get(`${l.userId}|${l.paymentTypeId}|${l.currency}`)!
      : l.counted,
  }));
  // Never change a day that was confirmed a moment ago (by another click or another manager).
  await db.moneyCheck.upsert({
    where: { branchId_dayKey: { branchId: b.id, dayKey: data.day } },
    create: { branchId: b.id, dayKey: data.day },
    update: {},
  });
  const saved = await db.moneyCheck.updateMany({
    where: { branchId: b.id, dayKey: data.day, status: { not: "CONFIRMED" } },
    data: { lines: merged as never, note: data.note },
  });
  if (!saved.count) fail(400, "This day is confirmed and locked. It cannot be changed.");
  await logActivity({
    user,
    action: "moneycheck.save",
    entity: "moneycheck",
    entityId: `${b.id}:${data.day}`,
    summary: `Saved counted money for ${b.name}, ${data.day}`,
    after: data.lines,
    branchId: b.id,
  });
  return { ok: true };
});
