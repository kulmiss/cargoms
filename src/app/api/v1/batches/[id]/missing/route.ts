import { route } from "@/lib/api";
import { loadBatch, missingBoxes } from "@/modules/batches/service";

// Boxes not scanned (missing list) for this batch.
export const GET = route({ perm: ["batches.view", "scan.do"], feature: "batches" }, async ({ user, params }) => {
  const { batch, isOrigin } = await loadBatch(params.id, user);
  const boxes = await missingBoxes(batch.id, isOrigin || user.allBranches ? null : user.branchId);
  return { boxes };
});
