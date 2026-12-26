import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { canSeeBranch } from "@/lib/auth";
import { addAlert } from "@/lib/alerts";
import { money } from "@/lib/limits";
import { formatMoney } from "@/lib/money";

const Schema = z.object({
  decision: z.enum(["PAY", "FIX", "NOTHING"], { message: "Please choose what to do." }),
  amount: money("The amount").optional(),
  note: z.string().trim().max(500, "The note is too long (500 letters max).").default(""),
});

const WORDS: Record<string, string> = { PAY: "Pay the customer", FIX: "Fix it", NOTHING: "No action" };

// The owner decides what to do with a damage report. Only one answer counts.
export const POST = route({ perm: "damage.decide", feature: "damage" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const r = await db.damageReport.findUnique({
    where: { id: params.id },
    include: {
      shipment: { select: { id: true, code: true, currency: true, originBranchId: true, destBranchId: true } },
    },
  });
  if (
    !r ||
    !(
      canSeeBranch(user, r.branchId) ||
      canSeeBranch(user, r.shipment.originBranchId) ||
      canSeeBranch(user, r.shipment.destBranchId)
    )
  )
    fail(404, "Not found.");
  const rep = r!;
  if (d.decision === "PAY" && !(d.amount && d.amount > 0))
    fail(400, "Please type how much money to give the customer.");
  if (rep.lost && d.decision === "FIX") fail(400, "A lost box cannot be fixed. Please choose another answer.");
  const subject = rep.lost ? "Lost box" : "Damage";
  const amount = d.decision === "PAY" ? d.amount! : null;
  const won = await db.damageReport.updateMany({
    where: { id: rep.id, status: "WAITING" },
    data: {
      status: "DONE",
      decision: d.decision,
      amount,
      currency: amount == null ? null : rep.shipment.currency,
      answerNote: d.note,
      answeredBy: user.name,
      answeredAt: new Date(),
    },
  });
  if (!won.count) fail(400, "This was already answered.");
  const what = d.decision === "PAY" ? `${WORDS.PAY} ${formatMoney(amount!, rep.shipment.currency)}` : WORDS[d.decision];
  await logActivity({
    user,
    action: "damage.answer",
    entity: "shipment",
    entityId: rep.shipmentId,
    summary: `Answered ${rep.lost ? "lost box" : "damage"} on ${rep.shipment.code}: ${what}${d.note ? ` (${d.note})` : ""}`,
    after: { ...d, amount },
    branchId: rep.branchId,
  });
  await addAlert({
    type: "damage_answer",
    level: "info",
    title: `${subject} on ${rep.shipment.code}: ${what}`,
    body: d.note,
    link: "/damage",
    branchId: rep.branchId,
    permission: "damage.report",
  });
  return { ok: true };
});
