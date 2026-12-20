import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { ItemPatchSchema } from "@/modules/supplies/service";

// Change a supply: name, unit, alert number, in use or not. Things are never deleted (the history keeps them).
export const PATCH = route({ perm: "supplies.items", feature: "supplies" }, async ({ req, user, params }) => {
  const d = await body(req, ItemPatchSchema);
  const old = await db.supplyItem.findUnique({ where: { id: params.id } });
  if (!old) fail(404, "Not found.");
  const item = await db.supplyItem.update({ where: { id: params.id }, data: d });
  await logActivity({
    user,
    action: "supply.item_change",
    entity: "supply",
    entityId: item.id,
    summary: `Changed supply "${item.name}"`,
    before: old,
    after: d,
    branchId: null,
  });
  return { item };
});
