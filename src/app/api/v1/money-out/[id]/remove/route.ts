import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { canSeeBranch } from "@/lib/auth";
import { dayKey } from "@/lib/dates";
import { MAX_TEXT } from "@/lib/limits";
import { formatMoney, toNum } from "@/lib/money";

const Schema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Please type why it is wrong.")
    .max(MAX_TEXT, `The reason is too long (${MAX_TEXT} letters max).`),
});

// A wrong line. It stays in the list with a line through it, but it is not counted any more.
export const POST = route({ perm: "moneyout.add", feature: "money_out" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const row = await db.moneyOut.findUnique({
    where: { id: params.id },
    include: { branch: { select: { city: { select: { country: { select: { timeZone: true } } } } } } },
  });
  if (!row || !canSeeBranch(user, row.branchId)) fail(404, "Not found.");
  const r = row!;
  if (!user.allBranches && r.dayKey !== dayKey(new Date(), r.branch.city.country.timeZone))
    fail(400, "You can remove a line only on the same day. Please ask the main office.");
  const won = await db.moneyOut.updateMany({
    where: { id: r.id, removedAt: null },
    data: { removedAt: new Date(), removedBy: user.name, removedReason: d.reason },
  });
  if (!won.count) fail(400, "This line was already removed.");
  await logActivity({
    user,
    action: "money_out.remove",
    entity: "money_out",
    entityId: r.id,
    summary: `Removed money out: ${formatMoney(toNum(r.amount), r.currency)} (${r.what}). Why: ${d.reason}`,
    branchId: r.branchId,
  });
  return { ok: true };
});
