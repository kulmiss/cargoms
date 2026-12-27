import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { missingBoxes, alertMissing, loadBatch } from "@/modules/batches/service";
import { many } from "@/lib/plural";
import { oneScan, SCAN_STEPS } from "@/modules/scan/service";

const Schema = z.object({ text: z.string().min(1), step: z.enum(SCAN_STEPS) });

// One scan of a QR sticker (phone camera or USB scanner). The driver app sends its scans to /scan/many.
export const POST = route({ perm: ["scan.do", "trips.drive"], feature: "scan" }, async ({ req, user }) =>
  oneScan(user, await body(req, Schema)),
);

// Finish the arrival: list what is missing and tell the branch.
export const PUT = route({ perm: "scan.do", feature: "scan" }, async ({ req, user }) => {
  const { batchId } = await body(req, z.object({ batchId: z.string() }));
  // Only branches in the arrival city (or people who see all branches) can finish the arrival.
  const { batch: b } = await loadBatch(batchId, user);
  if (!user.allBranches && user.cityId !== b.toCityId) fail(404, "Batch not found.");
  if (b.status === "AT_BRANCH")
    fail(400, "This batch has not left the sending branch yet. You can finish the arrival after it comes.");
  const boxes = await missingBoxes(b.id, user.allBranches ? null : user.branchId);
  const missing = boxes.filter((x) => !x.branchIn);
  if (missing.length && user.branchId) await alertMissing(b.id, b.code, user.branchId, missing.length);
  await logActivity({
    user,
    action: "scan.finish",
    entity: "batch",
    entityId: b.id,
    summary: `Finished arrival scan of ${b.code}: ${many(missing.length, "box", "boxes")} missing`,
  });
  return { missing };
});
