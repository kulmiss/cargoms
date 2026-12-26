// Lost boxes. Before, an item whose box never came was stuck: no pick up, no cancel, and a return never started.
// Now a manager of the pickup branch marks the box as lost. The other boxes go on, and the owner decides the money.
import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";
import type { CurrentUser } from "@/lib/auth";
import { isOn } from "@/lib/features";
import { formatMoney } from "@/lib/money";
import { isLost, LOST_STEPS } from "@/lib/lost";
import { checkReady, refreshBatch } from "@/modules/batches/service";
import { uncountShipment } from "@/modules/loyalty/service";
import { closeReturnAsk } from "@/modules/returns/not-picked-up";
import { askFullRefund, tellRefundAsked } from "@/modules/returns/refund-ask";
import { returnTripOf } from "@/modules/returns/service";
import type { FullShipment } from "@/modules/shipments/service";

const onTheWay = { in: ["AT_AIRPORT" as const, "FLYING" as const, "ARRIVED" as const] };
const ALL_LOST = "All boxes are lost.";

export async function markLost(sh: FullShipment, number: number, note: string, user: CurrentUser) {
  const boxCode = `${sh.code}-${number}`;
  const done = await db.$transaction(async (tx) => {
    // Lock the item, so the last two boxes marked at the same moment see each other.
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${sh.id} FOR UPDATE`;
    const won = await tx.box.updateMany({
      where: { shipmentId: sh.id, number, lostAt: null, branchInAt: null, shipment: { status: onTheWay } },
      data: { lostAt: new Date() },
    });
    if (!won.count) fail(409, "This box was just changed by someone else. Please open the item again.");
    const report = await tx.damageReport.create({
      data: {
        shipmentId: sh.id,
        branchId: sh.destBranchId,
        boxNumbers: [number],
        note,
        photos: [],
        step: sh.status,
        lost: true,
        reportedById: user.id,
        reportedByName: user.name,
      },
    });
    const boxes = await tx.box.findMany({
      where: { shipmentId: sh.id },
      select: { lostAt: true, branchInAt: true },
    });
    if (!boxes.every(isLost)) return { reportId: report.id, all: false, paid: 0, refundId: "" };
    // Nothing is left to pick up: the item ends here, like a cancelled one.
    await tx.shipment.update({ where: { id: sh.id }, data: { status: "CANCELLED", cancelReason: ALL_LOST } });
    await uncountShipment(tx, sh);
    await closeReturnAsk(tx, sh.id, ALL_LOST);
    return { reportId: report.id, all: true, ...(await askFullRefund(tx, sh, ALL_LOST, user)) };
  });
  await logActivity({
    user,
    action: "box.lost",
    entity: "shipment",
    entityId: sh.id,
    summary: `Marked box ${boxCode} as lost: ${note}${done.all ? `. ${ALL_LOST}` : ""}`,
    branchId: sh.destBranchId,
  });
  const damageOn = await isOn("damage");
  await addAlert({
    type: "damage",
    level: "danger",
    title: `Lost box: ${boxCode}`,
    body: `${sh.destBranch.name}: ${note} ${
      damageOn ? "Please decide if we pay the customer." : 'Turn on "Damage reports" in Feature Switches to answer.'
    }`,
    link: damageOn ? `/damage?answer=${done.reportId}` : "/features",
    permission: "damage.decide",
  });
  if (done.paid > 0)
    await tellRefundAsked(
      sh.code,
      `All boxes are lost. The customer paid ${formatMoney(done.paid, sh.currency)}.`,
      done.refundId,
    );
  // The other boxes may all be here already.
  const ready = !done.all && (await checkReady(sh.id, user));
  const back = done.all || ready ? null : await returnTripOf(sh.id);
  if (sh.batchId) await refreshBatch(sh.batchId);
  return { ready, allLost: done.all, goesBack: back?.code ?? null };
}

/** The question about this box has no meaning any more. An answer that was given stays. */
async function closeLostReport(shipmentId: string, number: number, why: string, user: CurrentUser) {
  await db.damageReport.updateMany({
    where: { shipmentId, lost: true, boxNumbers: { has: number }, status: "WAITING" },
    data: { status: "DONE", decision: "NOTHING", answerNote: why, answeredBy: user.name, answeredAt: new Date() },
  });
}

/** Marked by mistake. Only while the item is still on the way (later, scan the box when it comes). */
export async function undoLost(sh: FullShipment, number: number, user: CurrentUser) {
  const won = await db.box.updateMany({
    where: { shipmentId: sh.id, number, lostAt: { not: null }, branchInAt: null, shipment: { status: onTheWay } },
    data: { lostAt: null },
  });
  if (!won.count) fail(409, "This item was just changed by someone else. Please open it again.");
  await closeLostReport(sh.id, number, "The box is not lost.", user);
  await logActivity({
    user,
    action: "box.not_lost",
    entity: "shipment",
    entityId: sh.id,
    summary: `Box ${sh.code}-${number} is not lost`,
    branchId: sh.destBranchId,
  });
}

/** A lost box was scanned in at the pickup branch after all. */
export async function lostBoxFound(sh: { id: string; code: string }, number: number, user: CurrentUser) {
  const paid = await db.damageReport.findFirst({
    where: { shipmentId: sh.id, lost: true, boxNumbers: { has: number }, decision: "PAY" },
    select: { amount: true, currency: true },
  });
  await closeLostReport(sh.id, number, "The box was found.", user);
  await addAlert({
    type: "damage",
    level: "info",
    title: `Lost box found: ${sh.code}-${number}`,
    body: paid
      ? `The answer before was: pay the customer ${formatMoney(paid.amount!, paid.currency ?? "")}. Please check if that is still right.`
      : "It was scanned in at the pickup branch.",
    link: `/shipments?open=${sh.id}`,
    permission: "damage.decide",
  });
}

/** Why this box can not be marked now (null = it can). */
export function lostProblem(sh: FullShipment, number: number, lost: boolean) {
  const box = sh.boxes.find((b) => b.number === number);
  if (!box) return "This box is not in the shipment.";
  if (!LOST_STEPS.includes(sh.status))
    return lost
      ? "A box can be marked as lost only after the item left the sending branch, and before it is ready."
      : "This cannot be changed now. If the box comes, scan it in.";
  if (box.branchInAt) return "This box is at the pickup branch. It is not lost.";
  if (lost && box.lostAt) return "This box is marked as lost already.";
  if (!lost && !box.lostAt) return "This box is not marked as lost.";
  return null;
}
