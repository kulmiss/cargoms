import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { isOn } from "@/lib/features";
import { addAlert } from "@/lib/alerts";
import { logActivity } from "@/lib/activity";

/** Find items waiting too long at the pickup branch. The owner decides: return or keep. */
export async function markNotPickedUp() {
  if (!(await isOn("not_picked_up"))) return 0;
  const s = await getSettings();
  const limit = new Date(Date.now() - s.notPickedUpDays * 864e5);
  const late = await db.shipment.findMany({ where: { status: "READY", notPickedUpAt: null, decision: null, readyAt: { lt: limit } }, take: 200, include: { destBranch: true } });
  for (const sh of late) {
    await db.shipment.update({ where: { id: sh.id }, data: { notPickedUpAt: new Date() } });
    if (await isOn("requests")) {
      await db.ownerRequest.create({ data: { type: "NOT_PICKED_UP", shipmentId: sh.id, branchId: sh.destBranchId, reason: `Not picked up after ${s.notPickedUpDays} days.`, askedById: "system", askedByName: "System" } });
    }
    await logActivity({ action: "shipment.not_picked_up", entity: "shipment", entityId: sh.id, summary: `${sh.code} not picked up after ${s.notPickedUpDays} days`, branchId: sh.destBranchId });
  }
  if (late.length) {
    await addAlert({ type: "not_picked_up", level: "warn", title: `${late.length} item(s) not picked up`, body: `Waiting more than ${s.notPickedUpDays} days. Please decide: return or keep.`, link: "/requests", permission: "requests.decide" });
    for (const b of new Set(late.map((l) => l.destBranchId))) {
      const n = late.filter((l) => l.destBranchId === b).length;
      await addAlert({ type: "not_picked_up", level: "warn", title: `${n} item(s) not picked up at your branch`, body: "Please call the receivers. The owner will decide what to do.", link: "/shipments?status=NOT_PICKED_UP", branchId: b, permission: "pickup.do" });
    }
  }
  return late.length;
}
