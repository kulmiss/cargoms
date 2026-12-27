import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { addAlert } from "@/lib/alerts";
import { logActivity } from "@/lib/activity";
import { isOurFile } from "@/lib/storage";
import { parseScan } from "@/modules/scan/parse";

const Schema = z.object({
  kind: z.enum(["LOST", "LATE"]),
  box: z.string().max(500).optional(), // the box code or the sticker (only for a lost box)
  note: z.string().trim().min(3, "Please write what happened.").max(500, "The text is too long (500 letters max)."),
  photos: z
    .array(
      z
        .string()
        .max(500)
        .refine((u) => isOurFile(u), "Bad photo. Please take the photo again."),
    )
    .max(4, "You can add 4 photos at most.")
    .default([]),
});

// The driver tells the branch: a box is lost, or the trip is late. It only informs: a manager of the pickup branch still
// marks a box as lost. (A broken box goes to /damage.)
export const POST = route(
  { perm: "trips.drive", feature: ["batches", "drivers"], once: true },
  async ({ req, user, params }) => {
    const d = await body(req, Schema);
    const b = await db.batch.findUnique({
      where: { id: params.id },
      include: {
        shipments: {
          where: { status: { not: "CANCELLED" } },
          select: {
            code: true,
            destBranchId: true,
            returnOf: { select: { code: true } },
            boxes: { select: { number: true, branchInAt: true } },
          },
        },
      },
    });
    if (!b) fail(404, "Batch not found.");
    const batch = b!;
    const isIn = batch.driverInId === user.id && batch.status !== "AT_BRANCH";
    if (!isIn && batch.driverOutId !== user.id) fail(403, "This is not your trip.");

    let boxCode: string | null = null;
    let destBranchId: string | null = null;
    if (d.kind === "LOST") {
      const p = parseScan(d.box ?? "");
      if (!p) fail(400, "Please choose the lost box.", "box");
      const s = batch.shipments.find((x) => x.code === p!.code || x.returnOf?.code === p!.code);
      const number = p!.box ?? (s?.boxes.length === 1 ? s.boxes[0].number : null);
      const box = s?.boxes.find((x) => x.number === number);
      if (!s || !box) fail(400, "This box is not in your trip.", "box");
      if (box!.branchInAt) fail(400, "This box is at the pickup branch. It is not lost.", "box");
      boxCode = `${s!.code}-${number}`;
      destBranchId = s!.destBranchId;
    }
    const report = await db.driverReport.create({
      data: {
        batchId: batch.id,
        kind: d.kind,
        side: isIn ? "IN" : "OUT",
        boxCode,
        destBranchId,
        note: d.note,
        photos: d.photos,
        userId: user.id,
        userName: user.name,
      },
      select: { id: true },
    });
    const title =
      d.kind === "LOST" ? `The driver cannot find box ${boxCode}` : `The driver of batch ${batch.code} is late`;
    await logActivity({
      user,
      action: "driver.report",
      entity: "batch",
      entityId: batch.id,
      summary: `${title}: ${d.note}`,
      branchId: isIn ? (destBranchId ?? user.branchId) : batch.branchId,
    });
    // To the airport: the sending branch. From the airport: the pickup branch of the box, or every branch that waits.
    const branches = !isIn
      ? [batch.branchId]
      : destBranchId
        ? [destBranchId]
        : [...new Set(batch.shipments.map((s) => s.destBranchId))];
    for (const branchId of branches)
      await addAlert({
        type: "driver_report",
        level: "warn",
        title,
        body: `${user.name}: ${d.note}${d.photos.length ? " (with photo)" : ""}`,
        link: `/batches/${batch.id}`,
        branchId,
        permission: "batches.view",
      });
    return { ok: true, id: report.id };
  },
);
