import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { isOn } from "@/lib/features";
import { addAlert } from "@/lib/alerts";
import { logActivity } from "@/lib/activity";
import { closeNotPickedUp } from "@/modules/returns/not-picked-up";
import { many } from "@/lib/plural";

/** Find items waiting too long at the pickup branch. The owner decides: return or keep. */
export async function markNotPickedUp() {
  if (!(await isOn("not_picked_up"))) return 0;
  // Questions about items that already left the branch need no answer any more.
  await closeNotPickedUp(db, { shipment: { status: { not: "READY" } } }, "The item is not at the branch any more.");
  const s = await getSettings();
  const limit = new Date(Date.now() - s.notPickedUpDays * 864e5);
  const late = await db.shipment.findMany({
    where: { status: "READY", notPickedUpAt: null, decision: null, readyAt: { lt: limit } },
    take: 200,
    include: { destBranch: true },
  });
  const marked: typeof late = [];
  let askId = ""; // the last question that was made
  for (const sh of late) {
    // Take the item first: if the job runs twice at the same moment (two servers, or the cron link too),
    // only one run asks the owner about it.
    const took = await db.shipment.updateMany({
      where: { id: sh.id, status: "READY", notPickedUpAt: null },
      data: { notPickedUpAt: new Date() },
    });
    if (!took.count) continue;
    marked.push(sh);
    // Also when "Refunds and returns" is off: the question waits there (like a refund after a cancel). Before, there
    // was no question at all, also not later, and the alert below opened a page that is turned off.
    const ask = await db.ownerRequest.create({
      data: {
        type: "NOT_PICKED_UP",
        shipmentId: sh.id,
        branchId: sh.destBranchId,
        reason: `Not picked up after ${s.notPickedUpDays} days.${sh.returnOfId ? " It came back to the sender, and the sender did not take it." : ""}`,
        askedById: "system",
        askedByName: "System",
      },
    });
    askId = ask.id;
    await logActivity({
      action: "shipment.not_picked_up",
      entity: "shipment",
      entityId: sh.id,
      summary: `${sh.code} not picked up after ${s.notPickedUpDays} days`,
      branchId: sh.destBranchId,
    });
  }
  if (marked.length) {
    const requestsOn = await isOn("requests");
    await addAlert({
      type: "not_picked_up",
      level: "warn",
      title: `${many(marked.length, "item")} not picked up`,
      body: `Waiting more than ${s.notPickedUpDays} days. ${
        requestsOn
          ? "Please decide: return or keep."
          : 'Turn on "Refunds and returns" in Feature Switches to decide: return or keep.'
      }`,
      // One item: the alert opens its answer window. More items: the list.
      link: requestsOn ? (marked.length === 1 ? `/requests?answer=${askId}` : "/requests") : "/features",
      permission: "requests.decide",
    });
    for (const b of new Set(marked.map((l) => l.destBranchId))) {
      const n = marked.filter((l) => l.destBranchId === b).length;
      await addAlert({
        type: "not_picked_up",
        level: "warn",
        title: `${many(n, "item")} not picked up at your branch`,
        body: "Please call the receivers. You will be told what to do.",
        link: "/shipments?status=NOT_PICKED_UP",
        branchId: b,
        permission: "pickup.do",
      });
    }
  }
  return marked.length;
}
