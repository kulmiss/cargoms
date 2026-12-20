import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { NewItemSchema } from "@/modules/supplies/service";

// The supply list (bags, tape...). Everyone who sees supplies can read it. Only the owner changes it.
export const GET = route({ perm: ["supplies.view", "shipments.create"], feature: "supplies" }, async () => {
  const items = await db.supplyItem.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return { items };
});

export const POST = route({ perm: "supplies.items", feature: "supplies" }, async ({ req, user }) => {
  const d = await body(req, NewItemSchema);
  const item = await db.supplyItem.create({ data: d });
  await logActivity({
    user,
    action: "supply.item_add",
    entity: "supply",
    entityId: item.id,
    summary: `Added supply "${item.name}" (alert under ${item.lowAt})`,
    after: d,
    branchId: null,
  });
  return { item };
});
