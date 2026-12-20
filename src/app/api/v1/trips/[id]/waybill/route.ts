import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { can, canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { isOurFile } from "@/lib/storage";

const Schema = z.object({
  awbNumber: z.string().trim().min(3, "Please type the waybill number.").max(40),
  awbPhotoUrl: z.string().nullable().optional(),
});

// The driver types the air waybill number (and takes a photo) after giving the boxes to the airline.
export const POST = route(
  { perm: ["trips.drive", "batches.manage"], feature: ["batches", "drivers"] },
  async ({ req, user, params }) => {
    const d = await body(req, Schema);
    const b = await db.batch.findUnique({ where: { id: params.id } });
    if (!b) fail(404, "Batch not found.");
    const isDriver = b!.driverOutId === user.id;
    const isManager = can(user, "batches.manage") && canSeeBranch(user, b!.branchId);
    if (!isDriver && !isManager) fail(403, "This is not your trip.");
    // The driver's trip ends when the boxes arrive. After that only the branch manager can change the waybill.
    if (!isManager && !["AT_BRANCH", "AT_AIRPORT", "FLYING"].includes(b!.status))
      fail(400, "This trip is over. Ask the branch manager to change the waybill.");
    if (!isOurFile(d.awbPhotoUrl)) fail(400, "Bad photo.");
    await db.batch.update({
      where: { id: b!.id },
      data: { awbNumber: d.awbNumber, ...(d.awbPhotoUrl !== undefined ? { awbPhotoUrl: d.awbPhotoUrl } : {}) },
    });
    await logActivity({
      user,
      action: "batch.waybill",
      entity: "batch",
      entityId: b!.id,
      summary: `${b!.code}: air waybill ${d.awbNumber}${d.awbPhotoUrl ? " (with photo)" : ""}`,
      before: { awbNumber: b!.awbNumber },
      after: { awbNumber: d.awbNumber },
      branchId: b!.branchId,
    });
    return { ok: true };
  },
);
