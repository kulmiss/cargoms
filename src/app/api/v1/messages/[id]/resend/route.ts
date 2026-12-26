import { route, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { phoneNow, resend } from "@/modules/messages/notify";

/** The same message to the same phone: at most this many in one hour (the first one counts too). */
const RESEND_SAME_PER_HOUR = 4;
/** One worker: at most this many "Send again" in one hour. */
const RESEND_WORKER_PER_HOUR = 30;

// Resend button for workers.
export const POST = route({ perm: "messages.resend", feature: "messages" }, async ({ user, params }) => {
  const m = await db.messageLog.findUnique({
    where: { id: params.id },
    include: { shipment: { include: { receiver: { select: { phone: true } } } } },
  });
  if (!m) fail(404, "Message not found.");
  if (m!.kind === "RESET_CODE") fail(400, "Password codes cannot be sent again from here.");
  if (m!.shipment && !(canSeeBranch(user, m!.shipment.originBranchId) || canSeeBranch(user, m!.shipment.destBranchId)))
    fail(404, "Message not found.");
  // A message that belongs to no item (a test message): only people who see all branches, or the same branch.
  if (!m!.shipment && !user.allBranches && !canSeeBranch(user, m!.branchId)) fail(404, "Message not found.");
  // Each message costs money and goes to a customer's phone. Before, "Send again" had no limit:
  // one worker (or a stolen login) could send hundreds of messages in a minute.
  const to = phoneNow(m!);
  const hourAgo = new Date(Date.now() - 60 * 60_000);
  const [sameMessage, byMe] = await Promise.all([
    db.messageLog.count({
      where: { to, kind: m!.kind, shipmentId: m!.shipmentId, createdAt: { gt: hourAgo } },
    }),
    db.activityLog.count({ where: { userId: user.id, action: "message.resend", at: { gt: hourAgo } } }),
  ]);
  if (sameMessage >= RESEND_SAME_PER_HOUR)
    fail(
      429,
      `This message was already sent ${sameMessage} times in the last hour. Please wait before you send it again.`,
    );
  if (byMe >= RESEND_WORKER_PER_HOUR)
    fail(429, `You sent ${byMe} messages again in the last hour. Please wait before you send more.`);
  const n = await resend(m!.id);
  await logActivity({
    user,
    action: "message.resend",
    entity: "shipment",
    entityId: m!.shipmentId ?? "",
    summary: `Sent again a message to ${to}${m!.shipment ? ` (${m!.shipment.code})` : ""}`,
  });
  return { message: { id: n.id, status: n.status } };
});
