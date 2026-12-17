import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { alertLow, changeCount, loadItems } from "@/modules/supplies/service";

const Schema = z.object({
  branchId: z.string().min(1).optional(),
  itemId: z.string().min(1, "Please pick a supply."),
  kind: z.enum(["COUNTED", "TAKEN_OUT"]),
  qty: z.coerce.number().int("Please type a whole number.").min(0, "The number cannot be below 0.").max(100000, "This number is too big."),
  reason: z.string().trim().min(3, "Please write the reason.").max(200, "The reason is too long (200 letters max)."),
});

// By hand at the branch: "count again" (the real number) or "take out" (broken, lost...).
export const POST = route({ perm: "supplies.change", feature: "supplies" }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const branchId = user.allBranches ? d.branchId : user.branchId;
  if (!branchId || !canSeeBranch(user, branchId)) fail(404, "Branch not found.");
  if (!(await db.branch.findUnique({ where: { id: branchId! }, select: { id: true } }))) fail(404, "Branch not found.");
  if (d.kind === "TAKEN_OUT" && d.qty < 1) fail(400, "Please type how many you take out (1 or more).");
  const item = (await loadItems([d.itemId])).get(d.itemId)!;
  const c = await db.$transaction((tx) => changeCount(tx, { itemId: d.itemId, branchId: branchId!, kind: d.kind, qty: d.kind === "TAKEN_OUT" ? -d.qty : d.qty, reason: d.reason, user }));
  await logActivity({ user, action: d.kind === "COUNTED" ? "supply.count" : "supply.take_out", entity: "supply", entityId: d.itemId, summary: d.kind === "COUNTED" ? `Counted ${item.name} again: ${c.before} → ${c.after} (${d.reason})` : `Took out ${d.qty} ${item.name}: ${d.reason}`, before: { count: c.before }, after: { count: c.after }, branchId });
  await alertLow([c]);
  return { count: c.after };
});
