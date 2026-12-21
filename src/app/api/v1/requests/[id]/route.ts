import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { canSeeBranch } from "@/lib/auth";
import { addAlert } from "@/lib/alerts";
import { dayKey } from "@/lib/dates";
import { toNum, round2 } from "@/lib/money";
import { atAirportIfAllOut } from "@/modules/batches/service";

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
    include: { shipment: { include: { payments: { orderBy: { at: "desc" } } } } },
  });
  // Only requests this person can see (the list shows only them too).
  if (!r || !canSeeBranch(user, r.branchId)) fail(404, "Not found.");
  if (r!.status !== "WAITING") fail(400, "This was already answered.");
  const rq = r!;
  if (rq.type === "NOT_PICKED_UP" && !d.decision) fail(400, "Please choose: return the item or keep it.");
  // Rule (16 Dec 2026): the money goes back from the branch that TOOK it, in the same money type,
  // not from the branch that asked. So no branch must give back money it never had.
  const took = rq.shipment.payments.find((p) => toNum(p.amount) > 0);
  const branch = await db.branch.findUniqueOrThrow({
    where: { id: took?.branchId ?? rq.branchId },
    include: { city: { include: { country: true } } },
  });
  let leftBatch: string | null = null;
  await db.$transaction(async (tx) => {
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
    // Lock the item, so two answers at the same moment wait for each other.
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${rq.shipmentId} FOR UPDATE`;
    const now = await tx.shipment.findUniqueOrThrow({
      where: { id: rq.shipmentId },
      select: {
        status: true,
        batchId: true,
        payments: { select: { amount: true } },
        boxes: { select: { airportOutAt: true } },
      },
    });
    if (rq.type === "REFUND" && d.answer === "YES" && rq.amount) {
      // Never give back more than what is still paid (the money goes back only once).
      const left = round2(now.payments.reduce((t, p) => t + toNum(p.amount), 0));
      if (left <= 0) fail(400, "This money was already given back.");
      const amount = Math.min(toNum(rq.amount), left);
      // The money goes back to the customer from this branch. It shows in the money check as minus.
      const last = took ?? rq.shipment.payments[0];
      const cash = await tx.paymentType.findFirst({ where: { kind: "CASH", active: true } });
      await tx.payment.create({
        data: {
          shipmentId: rq.shipmentId,
          branchId: branch.id,
          userId: rq.askedById,
          userName: rq.askedByName,
          amount: -amount,
          currency: rq.shipment.currency,
          paymentTypeId: last?.paymentTypeId ?? cash!.id,
          dayKey: dayKey(new Date(), branch.city.country.timeZone),
        },
      });
      await tx.shipment.update({ where: { id: rq.shipmentId }, data: { paid: false } });
    }
    if ((rq.type === "RETURN" && d.answer === "YES") || d.decision === "RETURN") {
      // The receiver may have taken it while the owner was deciding.
      if (["PICKED_UP", "CANCELLED", "RETURNED"].includes(now.status))
        fail(400, "This item is already picked up, cancelled or returned. It cannot be returned now.");
      // Still at the sending branch: it leaves its flight batch (like a cancelled item). Before, it stayed in the
      // batch: the batch never went "At airport" by itself, and the arrival branch saw its box as missing.
      const atSender = now.status === "SAVED" || now.status === "IN_BATCH";
      if (atSender && now.boxes.some((b) => b.airportOutAt))
        fail(
          400,
          "A box of this item is already with the airline. It cannot be returned now. Ask again when it arrives.",
        );
      await tx.shipment.update({
        where: { id: rq.shipmentId },
        data: { status: "RETURNED", decision: "RETURN", ...(atSender ? { batchId: null } : {}) },
      });
      if (atSender) leftBatch = now.batchId;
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
  // The item left its batch: the boxes left may all be with the airline already.
  if (leftBatch) await atAirportIfAllOut(leftBatch, user);
  await addAlert({
    type: "request_answer",
    level: "info",
    title: `Answer for ${rq.shipment.code} — ${what}`,
    body: d.note || (rq.type === "REFUND" && d.answer === "YES" ? "Give the money back to the customer." : ""),
    link: `/shipments?open=${rq.shipmentId}`,
    branchId: rq.branchId,
    permission: "requests.ask",
  });
  return { ok: true };
});
