import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { canSeeBranch } from "@/lib/auth";
import { addAlert } from "@/lib/alerts";
import { formatMoney, toNum, round2 } from "@/lib/money";
import { giveMoneyBack } from "@/modules/payments/service";
import { atAirportIfAllOut } from "@/modules/batches/service";
import { tellItemsLeft } from "@/modules/drivers/service";
import { loadShipment } from "@/modules/shipments/service";
import { closeNotPickedUp, closeReturnAsk } from "@/modules/returns/not-picked-up";
import { makeReturnTrip, tellReturnTrip, type ReturnTrip } from "@/modules/returns/service";

const Schema = z.object({
  answer: z.enum(["YES", "NO"]),
  decision: z.enum(["RETURN", "KEEP"]).optional(),
  note: z.string().max(500, "The note is too long (500 letters max).").default(""),
});

// The owner decides each case.
export const POST = route({ perm: "requests.decide", feature: "requests" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const r = await db.ownerRequest.findUnique({
    where: { id: params.id },
    include: { shipment: true },
  });
  // Only requests this person can see (the list shows only them too).
  if (!r || !canSeeBranch(user, r.branchId)) fail(404, "Not found.");
  if (r!.status !== "WAITING") fail(400, "This was already answered.");
  const rq = r!;
  if (rq.type === "NOT_PICKED_UP" && !d.decision) fail(400, "Please choose: return the item or keep it.");
  let givenBack: Awaited<ReturnType<typeof giveMoneyBack>> = [];
  let leftBatch: string | null = null;
  const giveBack = (rq.type === "RETURN" && d.answer === "YES") || d.decision === "RETURN";
  // Read before the transaction: inside it, only "tx" may use the database (see createShipment).
  const full = giveBack ? await loadShipment(rq.shipmentId) : null;
  let trip: ReturnTrip | null = null;
  await db.$transaction(async (tx) => {
    // Lock the item, so two answers at the same moment wait for each other. The item comes first, like in a cancel:
    // in the other order, an answer and a cancel at the same moment waited for each other ("Something went wrong").
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${rq.shipmentId} FOR UPDATE`;
    // A cancel at this moment makes the amount bigger. The answer is only for the amount that was on the screen.
    const asked = await tx.ownerRequest.findUniqueOrThrow({ where: { id: rq.id }, select: { amount: true } });
    if (toNum(asked.amount) !== toNum(rq.amount))
      fail(
        409,
        `The amount just changed to ${formatMoney(asked.amount, rq.shipment.currency)}. Please look at it again, then answer.`,
      );
    // Only one answer counts, even if "Yes" is clicked twice (no double refund).
    const won = await tx.ownerRequest.updateMany({
      where: { id: rq.id, status: "WAITING" },
      data: {
        status: rq.type === "NOT_PICKED_UP" ? "YES" : d.answer,
        decision: d.decision ?? null,
        answerNote: d.note,
        answeredBy: user.name,
        answeredAt: new Date(),
      },
    });
    if (!won.count) fail(400, "This was already answered.");
    const now = await tx.shipment.findUniqueOrThrow({
      where: { id: rq.shipmentId },
      select: {
        status: true,
        batchId: true,
        total: true,
        payments: { select: { amount: true, branchId: true, paymentTypeId: true }, orderBy: { at: "desc" } },
        boxes: { select: { airportOutAt: true } },
      },
    });
    if (rq.type === "REFUND" && d.answer === "YES" && rq.amount) {
      // Never give back more than what is still paid (the money goes back only once).
      const left = round2(now.payments.reduce((t, p) => t + toNum(p.amount), 0));
      if (left <= 0) fail(400, "This money was already given back.");
      const amount = Math.min(toNum(rq.amount), left);
      givenBack = await giveMoneyBack(tx, rq, now.payments, amount);
      // A part refund (the price was made lower) leaves the item paid.
      const stillPaid = now.status !== "CANCELLED" && left - amount > 0 && round2(left - amount) >= toNum(now.total);
      await tx.shipment.update({ where: { id: rq.shipmentId }, data: { paid: stillPaid } });
    }
    if (giveBack) {
      // The receiver may have taken it while the owner was deciding.
      if (["PICKED_UP", "CANCELLED", "RETURNED"].includes(now.status))
        fail(400, "This item is already picked up, cancelled or returned. It cannot be returned now.");
      if (full?.returnOfId)
        fail(400, "This item already came back to the sending branch. It cannot be returned again.");
      // Still at the sending branch: it leaves its flight batch (like a cancelled item). Before, it stayed in the
      // batch: the batch never went "At airport" by itself, and the arrival branch saw its box as missing.
      const atSender = now.status === "SAVED" || now.status === "IN_BATCH";
      if (atSender && now.boxes.some((b) => b.airportOutAt))
        fail(
          400,
          "A box of this item is already with the airline. It cannot be returned now. Ask again when it arrives.",
        );
      // Still on the way: it must arrive first. When all its boxes are scanned in, the trip back starts by itself
      // (see checkReady). Until then it keeps its step, so the pickup branch still sees it coming.
      const onTheWay = !atSender && now.status !== "READY";
      await tx.shipment.update({
        where: { id: rq.shipmentId },
        data: {
          decision: "RETURN",
          ...(onTheWay ? {} : { status: "RETURNED" as const }),
          ...(atSender ? { batchId: null } : {}),
        },
      });
      await closeNotPickedUp(tx, { shipmentId: rq.shipmentId }, "The item goes back to the sender.");
      // The branch may have asked "Return it?" too. Before, that question waited for ever, and "Yes" gave an error.
      await closeReturnAsk(tx, rq.shipmentId, "The item goes back to the sender.", "YES");
      if (atSender) leftBatch = now.batchId;
      if (now.status === "READY") trip = await makeReturnTrip(tx, full!, user);
    }
    if (d.decision === "KEEP") await tx.shipment.update({ where: { id: rq.shipmentId }, data: { decision: "KEEP" } });
  });
  const what =
    rq.type === "NOT_PICKED_UP"
      ? d.decision === "RETURN"
        ? "Return it"
        : "Keep it"
      : d.answer === "YES"
        ? "Yes"
        : "No";
  await logActivity({
    user,
    action: "request.answer",
    entity: "shipment",
    entityId: rq.shipmentId,
    summary: `Answered ${rq.type.toLowerCase().replace(/_/g, " ")} for ${rq.shipment.code}: ${what}${d.note ? ` (${d.note})` : ""}`,
    after: d,
    branchId: rq.branchId,
  });
  if (trip) await tellReturnTrip(full!, trip, user);
  // The item left its batch: the boxes left may all be with the airline already.
  if (leftBatch) {
    await tellItemsLeft(leftBatch, [rq.shipment.code], user);
    await atAirportIfAllOut(leftBatch, user);
  }
  // The branch that took the money must give it back, so that branch is told, with the amount.
  // Before, only the branch that asked was told "Give the money back", also when it never had the money.
  const sum = (x: { amount: number }) => formatMoney(x.amount, rq.shipment.currency);
  const here = givenBack.filter((x) => x.branchId === rq.branchId);
  const others = givenBack.filter((x) => x.branchId !== rq.branchId);
  for (const x of others)
    await addAlert({
      type: "request_answer",
      level: "warn",
      title: `Give money back for ${rq.shipment.code}`,
      body: `Give ${sum(x)} back to the customer. Your branch took this money.`,
      link: `/shipments?open=${rq.shipmentId}`,
      branchId: x.branchId,
      permission: "payments.take",
    });
  await addAlert({
    type: "request_answer",
    level: "info",
    title: `Answer for ${rq.shipment.code} — ${what}`,
    body: [
      ...here.map((x) => `Give ${sum(x)} back to the customer.`),
      ...others.map((x) => `${x.branchName} gives ${sum(x)} back to the customer.`),
      d.note,
    ]
      .filter(Boolean)
      .join(" "),
    link: `/shipments?open=${rq.shipmentId}`,
    branchId: rq.branchId,
    permission: "requests.ask",
  });
  return { ok: true };
});
