// Saves one scan. Used by the Scan page (one by one) and by the driver app (many together, also from hours ago).
import type { Prisma } from "@prisma/client";
import { fail } from "@/lib/api";
import { SHIPMENT_STATUS } from "@/lib/status";
import { db } from "@/lib/db";
import { canSeeBranch, can, type CurrentUser } from "@/lib/auth";
import { isOn } from "@/lib/features";
import { logActivity } from "@/lib/activity";
import { parseScan } from "@/modules/scan/parse";
import { refreshBatch, checkReady, missingBoxes, atAirportIfAllOut } from "@/modules/batches/service";
import { joinReturnTrip, returnTripOf } from "@/modules/returns/service";
import { isLost } from "@/lib/lost";
import { lostBoxFound } from "@/modules/lost/service";

/** BRANCH_OUT and BRANCH_GIVEN are only for drivers. They show who has the box. They never move the item. */
export const SCAN_STEPS = ["BRANCH_OUT", "AIRPORT_OUT", "AIRPORT_IN", "BRANCH_GIVEN", "BRANCH_IN", "CHECK"] as const;
export type ScanStep = (typeof SCAN_STEPS)[number];

const STEP_TEXT: Record<string, string> = {
  BRANCH_OUT: "Taken by the driver",
  AIRPORT_OUT: "Given to airline",
  AIRPORT_IN: "Collected at airport",
  BRANCH_GIVEN: "Given to the branch by the driver",
  BRANCH_IN: "In at branch",
};
const scanInclude = {
  boxes: { orderBy: { number: "asc" } },
  destBranch: { select: { name: true } },
  originBranch: { select: { name: true } },
  batch: { select: { id: true, code: true, status: true, createdAt: true, driverOutId: true, driverInId: true } },
} satisfies Prisma.ShipmentInclude;
/** The first box is here. Only from the steps before: another scan at the same moment may have made it READY already. */
const arrived = (id: string) =>
  db.shipment.updateMany({ where: { id, status: { in: ["AT_AIRPORT", "FLYING"] } }, data: { status: "ARRIVED" } });
/** The time of a scan: never in the future, and never before the batch was made (the clock of a phone can be wrong). */
const realTime = (at: Date | undefined, batchMade: Date | undefined) => {
  const now = new Date();
  if (!at || at > now) return now;
  return batchMade && at < batchMade ? batchMade : at;
};
const statusText = (st: string) => SHIPMENT_STATUS[st]?.label ?? st;

/**
 * One scan of a QR sticker. Drivers can only scan boxes of batches given to them.
 * at = when it was made, for a scan made without internet that comes later.
 */
export async function oneScan(user: CurrentUser, { text, step, at }: { text: string; step: ScanStep; at?: Date }) {
  const p = parseScan(text);
  if (!p)
    fail(400, "We cannot read this code. Please scan the QR sticker on a box, or type the box code, like ADD-48213-1.");
  const worker = can(user, "scan.do");
  // Before, a driver could still scan while the Drivers feature was off.
  const driversOn = can(user, "trips.drive") && (await isOn("drivers"));
  if (!worker && !driversOn) fail(403, "This feature is turned off.");
  const coming = step === "AIRPORT_IN" || step === "BRANCH_GIVEN" || step === "BRANCH_IN";
  let s = await db.shipment.findUnique({ where: { code: p!.code }, include: scanInclude });
  // A returned item: the old sticker now means its trip back. But a box that was lost on the way to the pickup branch
  // is not in that trip. When it comes to the pickup branch after all, it is scanned in on the first trip.
  const lostOnFirstTrip =
    s?.status === "RETURNED" &&
    coming &&
    s.boxes.some((b) => b.number === p!.box && isLost(b)) &&
    (canSeeBranch(user, s.destBranchId) || s.batch?.driverInId === user.id);
  // The driver brought it, and the branch scanned it in first. The item then goes on (picked up, or on its trip back),
  // but the driver's own scan still counts.
  const driverIsLate =
    step === "BRANCH_GIVEN" &&
    driversOn &&
    s?.batch?.driverInId === user.id &&
    ["PICKED_UP", "RETURNED"].includes(s.status) &&
    s.boxes.some((b) => b.number === (p!.box ?? 1) && b.branchInAt);
  if (s?.status === "RETURNED" && !lostOnFirstTrip && !driverIsLate)
    s = (await db.shipment.findUnique({ where: { returnOfId: s.id }, include: scanInclude })) ?? s;
  if (!s) fail(404, `${p!.code}: no item has this code. Check the code and try again.`);
  const sh = s!;
  const info = {
    code: sh.code,
    status: sh.status,
    from: sh.originBranch.name,
    to: sh.destBranch.name,
    boxes: sh.boxes.length,
    batch: sh.batch?.code ?? null,
  };
  const driverOut = driversOn && !!sh.batch && sh.batch.driverOutId === user.id;
  const driverIn = driversOn && !!sh.batch && sh.batch.driverInId === user.id;
  if (!worker && (step === "CHECK" || step === "BRANCH_IN")) fail(403, "Only the branch can do this scan.");
  if (step === "CHECK") {
    if (!(canSeeBranch(user, sh.originBranchId) || canSeeBranch(user, sh.destBranchId)))
      fail(403, "You cannot see this item. It is not from your branch or for your branch.");
    return {
      ok: true,
      info,
      shipmentId: sh.id,
      message: `Now: ${statusText(sh.status)}. ${SHIPMENT_STATUS[sh.status]?.help ?? ""}`.trim(),
    };
  }
  // A lost box may still come after the item ended (the other boxes were picked up, or all were lost).
  let ended = sh.status === "PICKED_UP" || sh.status === "CANCELLED" || lostOnFirstTrip;
  if (driverIsLate) ended = false;
  const lostCame = ended && coming && sh.boxes.some((b) => isLost(b) && (!p!.box || b.number === p!.box));
  if (sh.status === "CANCELLED" && !lostCame)
    fail(400, `STOP: ${sh.code} is cancelled. Do not send it. Put it to the side.`);
  // Returned before it left the sending branch: there is no trip back, the sender takes it there.
  if (sh.status === "RETURNED" && !lostCame && !driverIsLate)
    fail(400, `STOP: ${sh.code} is returned. Do not send it. Give it back to the sender at ${sh.originBranch.name}.`);
  const boxNo = p!.box ?? (sh.boxes.length === 1 ? 1 : null);
  if (boxNo == null)
    fail(
      400,
      `${sh.code} has ${sh.boxes.length} boxes, so we need to know which box. Scan the QR sticker on the box, or type the box code, like ${sh.code}-1.`,
    );
  const box = sh.boxes.find((b) => b.number === boxNo);
  if (!box)
    fail(
      400,
      `${sh.code} has only ${sh.boxes.length} box${sh.boxes.length === 1 ? "" : "es"}. There is no box ${boxNo}.`,
    );

  // Sent again, or sent late: this box has this scan already. Say so, also when the item went on since then.
  const stamp = { BRANCH_OUT: box!.takenAt, AIRPORT_OUT: box!.airportOutAt, AIRPORT_IN: box!.airportInAt };
  const mine = step === "BRANCH_OUT" || step === "AIRPORT_OUT" ? driverOut : driverIn;
  const again = mine && !isLost(box!) && !!stamp[step as keyof typeof stamp];
  if (sh.status === "PICKED_UP" && !lostCame && !driverIsLate && !again)
    fail(400, `${sh.code} was already picked up by the receiver.`);
  if (ended && !isLost(box!) && !again)
    fail(400, `${sh.code}-${boxNo} is not a lost box, and this item is closed already.`);
  let wasLost = isLost(box!);

  const now = realTime(at, sh.batch?.createdAt);
  let message = "";
  let already = false;
  let branchId: string;
  if (again) {
    already = true;
    branchId = coming ? sh.destBranchId : sh.originBranchId;
  } else if (step === "BRANCH_OUT") {
    if (!sh.batchId) fail(400, `${sh.code} is not in a flight batch. Do not take it. Ask the branch manager.`);
    if (!driverOut) fail(403, `${sh.code} is not in your trip. Do not take it.`);
    branchId = sh.originBranchId;
    already = !(
      await db.box.updateMany({
        where: { id: box!.id, takenAt: null, shipment: { batchId: sh.batchId } },
        data: { takenAt: now },
      })
    ).count;
    message = "Taken from the branch.";
  } else if (step === "BRANCH_GIVEN") {
    if (!driverIn) fail(403, `${sh.code} is not in your trip.`);
    if (["SAVED", "IN_BATCH"].includes(sh.status))
      fail(400, `${sh.code} is still at the sending branch. It has not been sent yet.`);
    branchId = sh.destBranchId;
    already = !(
      await db.box.updateMany({
        where: { id: box!.id, givenAt: null },
        data: { givenAt: now, airportInAt: box!.airportInAt ?? now },
      })
    ).count;
    if (!already) await arrived(sh.id);
    message = `Given to ${sh.destBranch.name}. The branch scans it in too.`;
  } else if (step === "AIRPORT_OUT") {
    if (!sh.batchId) fail(400, `${sh.code} is not in a flight batch yet. Ask the branch manager to add it.`);
    if (!driverOut && !(worker && canSeeBranch(user, sh.originBranchId)))
      fail(
        403,
        worker
          ? `${sh.code} is not from your branch. Do not send it.`
          : `${sh.code} is not in your trip. It is in batch ${sh.batch?.code ?? "(none)"}.`,
      );
    if (!["IN_BATCH", "AT_AIRPORT"].includes(sh.status))
      fail(400, `${sh.code} has already left. Now: ${statusText(sh.status)}.`);
    branchId = sh.originBranchId;
    // Only one scan can win, even if the same sticker is scanned twice at the same moment.
    // The item may be cancelled or taken out of the batch at this same moment. Lock it and look again,
    // so only one of the two can win (before: a cancelled item could have a box "with the airline").
    const boxId = box!.id;
    already = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${sh.id} FOR UPDATE`;
      const fresh = await tx.shipment.findUniqueOrThrow({
        where: { id: sh.id },
        select: { status: true, batchId: true },
      });
      if (!["IN_BATCH", "AT_AIRPORT"].includes(fresh.status) || fresh.batchId !== sh.batchId)
        fail(409, `${sh.code} was just changed by someone else. Please scan it again.`);
      const won = await tx.box.updateMany({
        where: { id: boxId, airportOutAt: null },
        data: { airportOutAt: now, lostAt: null },
      });
      return !won.count;
    });
    message = `Given to the airline.`;
  } else {
    const okIn = step === "AIRPORT_IN" && driverIn;
    if (!okIn && !(worker && canSeeBranch(user, sh.destBranchId)))
      fail(
        403,
        worker
          ? `${sh.code} is NOT for your branch. It goes to ${sh.destBranch.name}.`
          : `${sh.code} is not in your trip. Do not take it.`,
      );
    branchId = sh.destBranchId;
    if (["SAVED", "IN_BATCH"].includes(sh.status))
      fail(400, `${sh.code} is still at the sending branch. It has not been sent yet.`);
    if (step === "AIRPORT_IN") {
      already = !(await db.box.updateMany({ where: { id: box!.id, airportInAt: null }, data: { airportInAt: now } }))
        .count;
      if (!already) await arrived(sh.id);
      message = `Collected at the airport.`;
    } else {
      already = !(
        await db.box.updateMany({
          where: { id: box!.id, branchInAt: null },
          data: { branchInAt: now, airportInAt: box!.airportInAt ?? now },
        })
      ).count;
      if (!already) {
        await arrived(sh.id);
        // A manager may have marked this box as lost just before this scan. Before, the question "do we pay the
        // customer?" then stayed open for a box that is here.
        const now = await db.box.findUniqueOrThrow({
          where: { id: box!.id },
          select: { lostAt: true, shipment: { select: { status: true } } },
        });
        wasLost = !!now.lostAt;
        ended ||= now.shipment.status === "CANCELLED";
      }
      message = `Arrived at your branch.`;
    }
  }
  let ready = false;
  let back: { code: string } | null = null; // the trip back that started with this scan
  if (!already) {
    await db.scan.create({
      data: {
        shipmentId: sh.id,
        boxNumber: boxNo,
        step,
        branchId,
        userId: user.id,
        userName: user.name,
        at: now,
        savedAt: at ? new Date() : null,
      },
    });
    await logActivity({
      user,
      action: `scan.${step.toLowerCase()}`,
      entity: "shipment",
      entityId: sh.id,
      summary: `Scanned ${sh.code} box ${boxNo}: ${STEP_TEXT[step]}${at ? ` (made without internet, ${now.toISOString().slice(0, 16).replace("T", " ")} UTC)` : ""}`,
      branchId,
    });
    if (step === "BRANCH_IN") {
      if (wasLost) await lostBoxFound(sh, boxNo!, user);
      ready = await checkReady(sh.id, user);
      if (lostOnFirstTrip) back = await joinReturnTrip(sh.id, boxNo!);
      else if (!ready) back = await returnTripOf(sh.id);
    }
    if (sh.batchId) await refreshBatch(sh.batchId);
  }
  // Last box given to the airline: the whole batch is "At airport" by itself.
  let batchAtAirport = false;
  if (step === "AIRPORT_OUT" && sh.batchId && sh.batch?.status === "AT_BRANCH")
    batchAtAirport = await atAirportIfAllOut(sh.batchId, user, { ...sh.batch, branchId: sh.originBranchId }, now);
  // Progress of the batch for this step
  let progress = null;
  if (sh.batchId) {
    const boxes = await missingBoxes(
      sh.batchId,
      !coming || (step !== "BRANCH_IN" && driverIn) ? null : sh.destBranchId,
    );
    const has = { BRANCH_OUT: "taken", AIRPORT_OUT: "out", AIRPORT_IN: "airport", BRANCH_GIVEN: "given" } as const;
    const done = boxes.filter((b) => (step === "BRANCH_IN" ? b.branchIn : b[has[step]])).length;
    progress = { batchId: sh.batchId, batch: sh.batch?.code, done, total: boxes.length };
  }
  const boxCode = `${sh.code}-${boxNo}`;
  const boxText = `Box ${boxCode} (box ${boxNo} of ${sh.boxes.length} in this item).`;
  const reply = already
    ? `You scanned this box before. Nothing changed. ${boxText}`
    : wasLost && coming && !ready && !back
      ? `${message} ${boxText} This box was marked as lost. ${
          lostOnFirstTrip
            ? step !== "BRANCH_IN"
              ? `Bring it to ${sh.destBranch.name}.`
              : `The other boxes are on the way back to ${sh.originBranch.name}. Put this box to the side and tell your manager.`
            : ended
              ? "The item is closed already. Put the box to the side, call the receiver and tell your manager."
              : "Put it with the other boxes of this item."
        }`
      : ready
        ? `${message} ${boxText} ${sh.boxes.some((b) => b.number !== boxNo && isLost(b)) ? `The other boxes of ${sh.code} are here or lost.` : `All boxes of ${sh.code} are here.`} It is READY. The receiver gets a message.`
        : back
          ? `STOP: ${sh.code} must go back to ${sh.originBranch.name}. Do not give it out. Put it in a flight batch. Its new code is ${back.code}. The old sticker still works.`
          : batchAtAirport
            ? `${message} ${boxText} All boxes of batch ${sh.batch?.code} are now with the airline.`
            : `${message} ${boxText}`;
  return {
    ok: true,
    already,
    ready,
    goesBack: back?.code ?? null,
    message: reply,
    batchAtAirport,
    info,
    progress,
    shipmentId: sh.id,
    box: { code: boxCode, number: boxNo, of: sh.boxes.length },
  };
}
