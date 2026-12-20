import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { resend } from "@/modules/messages/notify";

// Resend button for workers.
export const POST = route({ perm: "messages.resend", feature: "messages" }, async ({ user, params }) => {
  const m = await db.messageLog.findUnique({ where: { id: params.id }, include: { shipment: true } });
  if (!m) fail(404, "Message not found.");
  if (m!.kind === "RESET_CODE") fail(400, "Password codes cannot be sent again from here.");
  if (m!.shipment && !(canSeeBranch(user, m!.shipment.originBranchId) || canSeeBranch(user, m!.shipment.destBranchId)))
    fail(404, "Message not found.");
  const n = await resend(m!.id);
  await logActivity({
    user,
    action: "message.resend",
    entity: "shipment",
    entityId: m!.shipmentId ?? "",
    summary: `Sent again a message to ${m!.to}${m!.shipment ? ` (${m!.shipment.code})` : ""}`,
  });
  return { message: { id: n.id, status: n.status } };
});
