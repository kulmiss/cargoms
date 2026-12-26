import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { alertLow, changeCount, loadItems } from "@/modules/supplies/service";

const Schema = z.object({
  branchId: z.string().min(1).optional(),
  itemId: z.string().min(1, "Please pick a supply."),
  // COUNTED = "Count again" (type the real number). USE = "Use" for things used by hand (tape, pens).
  kind: z.enum(["COUNTED", "USE"]),
  qty: z.coerce
    .number()
    .int("Please type a whole number.")
    .min(0, "The number cannot be below 0.")
    .max(100000, "This number is too big."),
  reason: z.string().trim().max(200, "The reason is too long (200 letters max).").default(""),
});

// At the branch: "Count again" (the real number, any supply) or "Use" (supplies used by hand).
export const POST = route({ perm: "supplies.change", feature: "supplies", once: true }, async ({ req, user }) => {
  const d = await body(req, Schema);
  const branchId = user.allBranches ? d.branchId : user.branchId;
  if (!branchId || !canSeeBranch(user, branchId)) fail(404, "Branch not found.");
  if (!(await db.branch.findUnique({ where: { id: branchId! }, select: { id: true } }))) fail(404, "Branch not found.");
  if (d.kind === "USE" && d.qty < 1) fail(400, "Please type how many you use (1 or more).");
  const item = (await loadItems([d.itemId], db, d.kind === "USE" ? "HAND" : undefined)).get(d.itemId)!;
  const reason = d.reason || (d.kind === "USE" ? "Opened a new one" : "Counted");
  const c = await db.$transaction((tx) =>
    changeCount(tx, {
      itemId: d.itemId,
      branchId: branchId!,
      kind: d.kind === "USE" ? "USED_HAND" : "COUNTED",
      qty: d.kind === "USE" ? -d.qty : d.qty,
      reason,
      user,
    }),
  );
  await logActivity({
    user,
    action: d.kind === "COUNTED" ? "supply.count" : "supply.use",
    entity: "supply",
    entityId: d.itemId,
    summary:
      d.kind === "COUNTED"
        ? `Counted ${item.name} again: ${c.before} → ${c.after}${d.reason ? ` (${d.reason})` : ""}`
        : `Used ${d.qty} ${item.name}`,
    before: { count: c.before },
    after: { count: c.after },
    branchId,
  });
  await alertLow([c]);
  return { count: c.after };
});
