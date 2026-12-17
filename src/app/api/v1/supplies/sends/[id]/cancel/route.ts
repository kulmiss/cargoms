import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";

// The owner cancels supplies that are still on the way (made by mistake). Counts do not change.
export const POST = route({ perm: "supplies.send", feature: "supplies" }, async ({ user, params }) => {
  const won = await db.supplySend.updateMany({ where: { id: params.id, status: "ON_THE_WAY" }, data: { status: "CANCELLED" } });
  if (!won.count) fail(409, "The branch already got them, or it was cancelled. Please open the list again.");
  const s = await db.supplySend.findUniqueOrThrow({ where: { id: params.id } });
  // An ask that this answered is waiting again.
  if (s.askId) await db.supplyAsk.updateMany({ where: { id: s.askId, status: "SENT" }, data: { status: "WAITING", sendId: null, answeredBy: null, answeredAt: null } });
  await logActivity({ user, action: "supply.send_cancel", entity: "supply_send", entityId: s.id, summary: "Cancelled supplies that were on the way", branchId: s.branchId });
  return { ok: true };
});
