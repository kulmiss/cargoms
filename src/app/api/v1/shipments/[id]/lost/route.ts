import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { canSeeBranch } from "@/lib/auth";
import { loadShipment } from "@/modules/shipments/service";
import { lostProblem, markLost, undoLost } from "@/modules/lost/service";

const Schema = z.object({
  box: z.number().int().min(1).max(1000),
  lost: z.boolean(),
  note: z.string().trim().max(500, "The text is too long (500 letters max).").default(""),
});

// A box never came: mark it as lost (or take the mark away). The same right as "Cancel shipments": a manager.
// Only the pickup branch knows that a box did not come.
export const POST = route({ perm: "shipments.cancel" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const s = await loadShipment(params.id);
  if (!s || !(canSeeBranch(user, s.originBranchId) || canSeeBranch(user, s.destBranchId)))
    fail(404, "Shipment not found.");
  const sh = s!;
  if (!canSeeBranch(user, sh.destBranchId)) fail(403, `Only ${sh.destBranch.name} can say that a box did not come.`);
  const problem = lostProblem(sh, d.box, d.lost);
  if (problem) fail(400, problem);
  if (!d.lost) {
    await undoLost(sh, d.box, user);
    return { ready: false, allLost: false, goesBack: null };
  }
  if (d.note.length < 3) fail(400, "Please write what the airline said.");
  return markLost(sh, d.box, d.note, user);
});
