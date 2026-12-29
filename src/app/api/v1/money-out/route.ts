import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { route, body, query, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { can } from "@/lib/auth";
import { dayKey, moveDay } from "@/lib/dates";
import { MAX_TEXT, money, photoUrl } from "@/lib/limits";
import { formatMoney, round2, toNum } from "@/lib/money";
import { checkDay, resolveBranch } from "@/modules/money-check/service";

const MAX_ROWS = 500;

// The list. A branch person sees only the own branch.
export const GET = route({ perm: "moneyout.view", feature: "money_out" }, async ({ req, user }) => {
  const q = query(req);
  const branchId = user.allBranches ? q.get("branchId") || null : (user.branchId ?? "__none__");
  const today = dayKey(new Date(), user.timeZone);
  const to = checkDay(q.get("to") || today, user.timeZone);
  const from = checkDay(q.get("from") || moveDay(dayKey(new Date(), user.timeZone), -29), user.timeZone);
  const where: Prisma.MoneyOutWhereInput = {
    dayKey: { gte: from <= to ? from : to, lte: from <= to ? to : from },
    ...(branchId ? { branchId } : {}),
  };
  const [rows, sums] = await Promise.all([
    db.moneyOut.findMany({
      where,
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: MAX_ROWS,
      include: {
        branch: { select: { name: true, city: { select: { country: { select: { timeZone: true } } } } } },
        paymentType: { select: { name: true } },
      },
    }),
    db.moneyOut.groupBy({ by: ["currency", "kind"], where: { ...where, removedAt: null }, _sum: { amount: true } }),
  ]);
  const totals = new Map<string, { currency: string; cost: number; bank: number }>();
  for (const s of sums) {
    const x = totals.get(s.currency) ?? { currency: s.currency, cost: 0, bank: 0 };
    x[s.kind === "BANK" ? "bank" : "cost"] = round2(toNum(s._sum.amount));
    totals.set(s.currency, x);
  }
  return {
    from,
    to,
    more: rows.length === MAX_ROWS,
    totals: [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency)),
    rows: rows.map(({ branch, paymentType, formKey: _formKey, ...r }) => ({
      ...r,
      amount: toNum(r.amount),
      branchName: branch.name,
      typeName: paymentType.name,
      canRemove:
        !r.removedAt &&
        can(user, "moneyout.add") &&
        (user.allBranches || r.dayKey === dayKey(new Date(), branch.city.country.timeZone)),
    })),
  };
});

const Schema = z.object({
  branchId: z.string().optional(),
  kind: z.enum(["COST", "BANK"], { message: "Please pick: a cost, or money to the bank." }),
  what: z.string().trim().max(MAX_TEXT, `This text is too long (${MAX_TEXT} letters max).`).default(""),
  amount: money("The amount"),
  currency: z.string().min(1, "Please pick the money type."),
  paymentTypeId: z.string().min(1, "Please pick where the money comes from."),
  note: z.string().trim().max(500, "The note is too long (500 letters max).").default(""),
  photoUrl: photoUrl(),
  // Made by the page when the form opens. A second click sends the same one, so the money is saved once.
  formKey: z.string().min(8).max(100),
});

export const POST = route({ perm: "moneyout.add", feature: "money_out" }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const b = await resolveBranch(user, d.branchId);
  const what = d.what || (d.kind === "BANK" ? "Money to the bank" : "");
  if (what.length < 2) fail(400, "Please type what the money was for, like rent or fuel.");
  const amount = round2(d.amount);
  if (amount <= 0) fail(400, "Please type the amount. It must be more than 0.");
  if (!b.city.country.currencies.includes(d.currency)) fail(400, `${d.currency} is not used at ${b.name}.`);
  const type = await db.paymentType.findUnique({ where: { id: d.paymentTypeId } });
  if (!type || !type.active) fail(400, "Please pick where the money comes from.");
  if (type!.countryId && type!.countryId !== b.city.countryId) fail(400, `${type!.name} is not used in this country.`);
  if (d.kind === "BANK" && type!.kind !== "CASH") fail(400, "Only cash can be taken to the bank.");

  // A second click at the same moment: only one is saved, both answers are the same.
  const made = await db.moneyOut.createMany({
    data: {
      branchId: b.id,
      dayKey: dayKey(new Date(), b.city.country.timeZone), // always today: nobody can add to a day that is over
      kind: d.kind,
      what,
      amount,
      currency: d.currency,
      paymentTypeId: type!.id,
      note: d.note,
      photoUrl: d.photoUrl ?? null,
      formKey: `${user.id}:${d.formKey}`,
      userId: user.id,
      userName: user.name,
    },
    skipDuplicates: true,
  });
  const row = await db.moneyOut.findUniqueOrThrow({
    where: { formKey: `${user.id}:${d.formKey}` },
    select: {
      id: true,
      branchId: true,
      kind: true,
      what: true,
      amount: true,
      currency: true,
      paymentTypeId: true,
      note: true,
      photoUrl: true,
    },
  });
  // The first press was saved, but its answer was lost. Then the worker changed the form and pressed again: that
  // change is not saved, so never say "Saved".
  const same =
    row.branchId === b.id &&
    row.kind === d.kind &&
    row.what === what &&
    toNum(row.amount) === amount &&
    row.currency === d.currency &&
    row.paymentTypeId === type!.id &&
    row.note === d.note &&
    row.photoUrl === (d.photoUrl ?? null);
  if (!made.count && !same)
    fail(
      409,
      "This was already saved the first time you pressed the button. What you changed after that is not saved. Look for it in the list.",
    );
  if (made.count)
    await logActivity({
      user,
      action: "money_out.add",
      entity: "money_out",
      entityId: row.id,
      summary: `${d.kind === "BANK" ? "Took to the bank" : "Paid a cost"}: ${formatMoney(amount, d.currency)} (${what})`,
      after: { kind: d.kind, what, amount, currency: d.currency, type: type!.name, note: d.note },
      branchId: b.id,
    });
  return { id: row.id };
});
