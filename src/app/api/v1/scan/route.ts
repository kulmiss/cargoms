import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { parseScan } from "@/modules/scan/parse";
import { refreshBatch, checkReady, missingBoxes, alertMissing } from "@/modules/batches/service";

const Schema = z.object({ text: z.string().min(1), step: z.enum(["AIRPORT_OUT", "AIRPORT_IN", "BRANCH_IN", "CHECK"]) });

const STEP_TEXT: Record<string, string> = { AIRPORT_OUT: "Given to airline", AIRPORT_IN: "Collected at airport", BRANCH_IN: "In at branch" };

// One scan of a QR sticker (phone camera or USB scanner).
export const POST = route({ perm: "scan.do", feature: "scan" }, async ({ req, user }) => {
  const { text, step } = await body(req, Schema);
  const p = parseScan(text);
  if (!p) fail(400, "This is not a CargoMS code.");
  const s = await db.shipment.findUnique({ where: { code: p!.code }, include: { boxes: { orderBy: { number: "asc" } }, destBranch: { select: { name: true } }, originBranch: { select: { name: true } }, batch: { select: { id: true, code: true, status: true } } } });
  if (!s) fail(404, `Code ${p!.code} was not found.`);
  const sh = s!;
  const info = { code: sh.code, status: sh.status, from: sh.originBranch.name, to: sh.destBranch.name, boxes: sh.boxes.length, batch: sh.batch?.code ?? null };
  if (step === "CHECK") {
    if (!(canSeeBranch(user, sh.originBranchId) || canSeeBranch(user, sh.destBranchId))) fail(403, "This item is not from or for your branch.");
    return { ok: true, info, shipmentId: sh.id, message: `${sh.code}: ${sh.status}` };
  }
  if (sh.status === "CANCELLED") fail(400, `${sh.code} is CANCELLED. Do not send it.`);
  if (sh.status === "PICKED_UP") fail(400, `${sh.code} was already picked up.`);
  const boxNo = p!.box ?? (sh.boxes.length === 1 ? 1 : null);
  if (boxNo == null) fail(400, `${sh.code} has ${sh.boxes.length} boxes. Please scan the sticker on the box.`);
  const box = sh.boxes.find((b) => b.number === boxNo);
  if (!box) fail(400, `${sh.code} has no box ${boxNo}.`);

  const now = new Date();
  let message = "";
  let already = false;
  let branchId: string;
  if (step === "AIRPORT_OUT") {
    if (!canSeeBranch(user, sh.originBranchId)) fail(403, `${sh.code} is not from your branch.`);
    if (!sh.batchId) fail(400, `${sh.code} is not in a flight batch. Ask the branch manager.`);
    if (!["IN_BATCH", "AT_AIRPORT"].includes(sh.status)) fail(400, `${sh.code} has already left (${sh.status}).`);
    branchId = sh.originBranchId;
    already = !!box!.airportOutAt;
    if (!already) await db.box.update({ where: { id: box!.id }, data: { airportOutAt: now } });
    message = `Box ${boxNo} of ${sh.boxes.length} given to airline.`;
  } else {
    if (!canSeeBranch(user, sh.destBranchId)) fail(403, `${sh.code} is NOT for your branch. It goes to ${sh.destBranch.name}.`);
    branchId = sh.destBranchId;
    if (["SAVED", "IN_BATCH"].includes(sh.status)) fail(400, `${sh.code} has not left the sending branch yet.`);
    if (step === "AIRPORT_IN") {
      already = !!box!.airportInAt;
      if (!already) {
        await db.box.update({ where: { id: box!.id }, data: { airportInAt: now } });
        if (["AT_AIRPORT", "FLYING"].includes(sh.status)) await db.shipment.update({ where: { id: sh.id }, data: { status: "ARRIVED" } });
      }
      message = `Box ${boxNo} of ${sh.boxes.length} collected at the airport.`;
    } else {
      already = !!box!.branchInAt;
      if (!already) {
        await db.box.update({ where: { id: box!.id }, data: { branchInAt: now, airportInAt: box!.airportInAt ?? now } });
        if (["AT_AIRPORT", "FLYING"].includes(sh.status)) await db.shipment.update({ where: { id: sh.id }, data: { status: "ARRIVED" } });
      }
      message = `Box ${boxNo} of ${sh.boxes.length} is in at the branch.`;
    }
  }
  let ready = false;
  if (!already) {
    await db.scan.create({ data: { shipmentId: sh.id, boxNumber: boxNo, step, branchId, userId: user.id, userName: user.name } });
    await logActivity({ user, action: `scan.${step.toLowerCase()}`, entity: "shipment", entityId: sh.id, summary: `Scanned ${sh.code} box ${boxNo}: ${STEP_TEXT[step]}`, branchId });
    if (step === "BRANCH_IN") ready = await checkReady(sh.id, user);
    if (sh.batchId) await refreshBatch(sh.batchId);
  }
  // Progress of the batch for this step
  let progress = null;
  if (sh.batchId) {
    const boxes = await missingBoxes(sh.batchId, step === "AIRPORT_OUT" ? null : sh.destBranchId);
    const done = boxes.filter((b) => (step === "AIRPORT_OUT" ? b.out : step === "AIRPORT_IN" ? b.airport : b.branchIn)).length;
    progress = { batchId: sh.batchId, batch: sh.batch?.code, done, total: boxes.length };
  }
  return { ok: true, already, ready, message: already ? `Already scanned. ${message}` : ready ? `${message} ${sh.code} is READY. The receiver gets a message.` : message, info, progress, shipmentId: sh.id };
});

// Finish the arrival: list what is missing and tell the branch.
export const PUT = route({ perm: "scan.do", feature: "scan" }, async ({ req, user }) => {
  const { batchId } = await body(req, z.object({ batchId: z.string() }));
  const b = await db.batch.findUnique({ where: { id: batchId } });
  if (!b) fail(404, "Batch not found.");
  const boxes = await missingBoxes(b!.id, user.allBranches ? null : user.branchId);
  const missing = boxes.filter((x) => !x.branchIn);
  if (missing.length && user.branchId) await alertMissing(b!.id, b!.code, user.branchId, missing.length);
  await logActivity({ user, action: "scan.finish", entity: "batch", entityId: b!.id, summary: `Finished arrival scan of ${b!.code}: ${missing.length} box(es) missing` });
  return { missing };
});
