import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { can, canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { isOurFile } from "@/lib/storage";
import { addAlert } from "@/lib/alerts";
import { tellDriver } from "@/modules/drivers/service";

const Schema = z.object({
  awbNumber: z.string().trim().min(3, "Please type the waybill number.").max(40).optional(),
  awbPhotoUrl: z.string().nullable().optional(),
  // Only when the driver wrote or changed it. Empty = no change, so a driver never takes away a number.
  flightNumber: z.string().trim().max(20, "The flight number is too long.").optional(),
});

// The driver types the air waybill number (and takes a photo) after giving the boxes to the airline. The real flight is
// often known only there, so the driver can write or correct the flight number too.
export const POST = route(
  { perm: ["trips.drive", "batches.manage"], feature: ["batches", "drivers"] },
  async ({ req, user, params }) => {
    const d = await body(req, Schema);
    const flight = d.flightNumber?.toUpperCase() || undefined;
    const b = await db.batch.findUnique({ where: { id: params.id } });
    if (!b) fail(404, "Batch not found.");
    // Only a photo is fine too, when the number is there already.
    if (!d.awbNumber && !flight && (d.awbPhotoUrl === undefined || !b!.awbNumber))
      fail(400, "Please type the waybill number or the flight number.", "awbNumber");
    const isDriver = b!.driverOutId === user.id;
    const isManager = can(user, "batches.manage") && canSeeBranch(user, b!.branchId);
    if (!isDriver && !isManager) fail(403, "This is not your trip.");
    // The driver's trip ends when the boxes arrive. After that only the branch manager can change the waybill.
    if (!isManager && !["AT_BRANCH", "AT_AIRPORT", "FLYING"].includes(b!.status))
      fail(400, "This trip is over. Ask the branch manager to change the waybill.");
    if (!isOurFile(d.awbPhotoUrl)) fail(400, "Bad photo.");
    const newFlight = flight && flight !== b!.flightNumber ? flight : undefined;
    // The same rule as for the manager.
    if (newFlight && !["AT_BRANCH", "AT_AIRPORT"].includes(b!.status))
      fail(400, "The flight number cannot change after the plane left.", "flightNumber");
    await db.batch.update({
      where: { id: b!.id },
      data: {
        ...(d.awbNumber ? { awbNumber: d.awbNumber } : {}),
        ...(d.awbPhotoUrl !== undefined ? { awbPhotoUrl: d.awbPhotoUrl } : {}),
        ...(newFlight ? { flightNumber: newFlight } : {}),
      },
    });
    const parts = [
      ...(d.awbNumber ? [`air waybill ${d.awbNumber}${d.awbPhotoUrl ? " (with photo)" : ""}`] : []),
      ...(newFlight ? [`flight ${newFlight}${b!.flightNumber ? ` (before: ${b!.flightNumber})` : ""}`] : []),
    ];
    await logActivity({
      user,
      action: "batch.waybill",
      entity: "batch",
      entityId: b!.id,
      summary: `${b!.code}: ${parts.join(", ") || "air waybill photo"}`,
      before: {
        ...(d.awbNumber ? { awbNumber: b!.awbNumber } : {}),
        ...(newFlight ? { flightNumber: b!.flightNumber } : {}),
      },
      after: {
        ...(d.awbNumber ? { awbNumber: d.awbNumber } : {}),
        ...(newFlight ? { flightNumber: newFlight } : {}),
      },
      branchId: b!.branchId,
    });
    if (newFlight) {
      // Both branches see the new number on the batch. The sending manager typed another one before: say it.
      if (b!.flightNumber && !isManager)
        await addAlert({
          type: "batch",
          level: "info",
          title: `Batch ${b!.code} is on another flight`,
          body: `${user.name}: flight ${newFlight}, not ${b!.flightNumber}.`,
          link: `/batches/${b!.id}`,
          branchId: b!.branchId,
          permission: "batches.manage",
        });
      // The driver at the other airport waits for this flight. Before the batch leaves, that trip does not show yet.
      if (b!.status === "AT_AIRPORT") await tellDriver(b!.driverInId, "CHANGED", b!.code, `Flight ${newFlight}.`, user);
    }
    return { ok: true };
  },
);
