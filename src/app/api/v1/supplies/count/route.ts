import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { alertLow, changeCount, loadItems } from "@/modules/supplies/service";

const Schema = z.object({
  branchId: z.string().min(1).optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1),
        qty: z.coerce
          .number()
          .int("Please type whole numbers.")
          .min(0, "A number cannot be below 0.")
          .max(100000, "This number is too big."),
      }),
    )
    .min(1, "Please type at least one number.")
    .max(200, "Too many lines (200 max)."),
  reason: z.string().trim().max(200, "The reason is too long (200 letters max).").default(""),
});

// "Count all": the real numbers of many supplies at one time. All are saved, or none.
export const POST = route({ perm: "supplies.change", feature: "supplies", once: true }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const branchId = user.allBranches ? d.branchId : user.branchId;
  if (!branchId || !canSeeBranch(user, branchId)) fail(404, "Branch not found.");
  if (!(await db.branch.findUnique({ where: { id: branchId! }, select: { id: true } }))) fail(404, "Branch not found.");
  if (new Set(d.lines.map((l) => l.itemId)).size !== d.lines.length) fail(400, "The same supply is in the list twice.");
  // Always the same order (by id), like mergeLines: two saves at the same moment then wait in line for each other.
  const lines = [...d.lines].sort((x, y) => (x.itemId < y.itemId ? -1 : 1));
  const items = await loadItems(lines.map((l) => l.itemId));
  const changes = await db.$transaction(async (tx) => {
    const out = [];
    for (const l of lines)
      out.push(
        await changeCount(tx, {
          itemId: l.itemId,
          branchId: branchId!,
          kind: "COUNTED",
          qty: l.qty,
          reason: d.reason || "Counted",
          user,
        }),
      );
    return out;
  });
  for (const c of changes) {
    const name = items.get(c.itemId)!.name;
    await logActivity({
      user,
      action: "supply.count",
      entity: "supply",
      entityId: c.itemId,
      summary: `Counted ${name} again: ${c.before} → ${c.after}${d.reason ? ` (${d.reason})` : ""}`,
      before: { count: c.before },
      after: { count: c.after },
      branchId,
    });
  }
  await alertLow(changes);
  return { saved: changes.length };
});
