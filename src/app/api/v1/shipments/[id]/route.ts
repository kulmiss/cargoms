import { z } from "zod";
import { money, personName, photoUrl, MAX_TEXT } from "@/lib/limits";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch, can } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { normalizePhone } from "@/lib/phone";
import { loadShipment, publicShipment, isEditable } from "@/modules/shipments/service";
import { getSettings } from "@/lib/settings";
import { forbiddenHits } from "@/lib/rules";
import { getLoyalty } from "@/modules/loyalty/service";
import { levelFor } from "@/lib/loyalty";

export const GET = route({ perm: "shipments.view" }, async ({ user, params }) => {
  const s = await loadShipment(params.id);
  if (!s || !(canSeeBranch(user, s.originBranchId) || canSeeBranch(user, s.destBranchId)))
    fail(404, "Shipment not found.");
  const [users, loyalty] = await Promise.all([
    db.user.findMany({ where: { id: { in: [s!.createdById] } }, select: { id: true, name: true } }),
    getLoyalty(),
  ]);
  // The sender's loyalty badge (count now, and the level now).
  const lvl = levelFor(loyalty.levels, s!.sender.loyaltyCount);
  // Only while loyalty is on (when it is off, nothing about loyalty shows, so nobody waits for a discount).
  const senderLoyalty = loyalty.on
    ? { count: s!.sender.loyaltyCount, level: lvl?.name ?? null, color: lvl?.color ?? null }
    : null;
  return { shipment: { ...publicShipment(s!), createdByName: users[0]?.name ?? "", senderLoyalty } };
});

const Schema = z.object({
  receiver: z
    .object({ phone: z.string().min(5).max(30), name: personName("Please type the receiver's name.") })
    .optional(),
  destBranchId: z.string().optional(),
  note: z.string().max(500).optional(),
  boxes: z
    .array(
      z.object({
        id: z.string(),
        description: z.string().trim().min(2).max(MAX_TEXT),
        declaredValue: money("The value"),
        photoUrl: photoUrl(),
      }),
    )
    .optional(),
});

// Workers can change a shipment until it leaves for the airport.
// Things that change the price (category, weight, city) cannot be changed: cancel and save again.
export const PATCH = route({ perm: "shipments.edit" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const s = await loadShipment(params.id);
  if (!s || !canSeeBranch(user, s.originBranchId)) fail(404, "Shipment not found.");
  const sh = s!;
  const LEFT = "This shipment has left the branch. It cannot be changed now.";
  if (!isEditable(sh.status) || sh.boxes.some((b) => b.airportOutAt)) fail(400, LEFT);
  const before: Record<string, unknown> = {},
    after: Record<string, unknown> = {};
  // A changed "what is inside" is checked for forbidden items, the same as a new item.
  const forbidden = (await getSettings()).forbiddenItems;
  const newWarnings: string[] = [];
  await db.$transaction(async (tx) => {
    // Lock the item and check again: the batch may be given to the airline at this same moment.
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${sh.id} FOR UPDATE`;
    const now = await tx.shipment.findUniqueOrThrow({
      where: { id: sh.id },
      select: { status: true, boxes: { select: { airportOutAt: true } } },
    });
    if (!isEditable(now.status) || now.boxes.some((b) => b.airportOutAt)) fail(400, LEFT);
    if (data.receiver) {
      const phone =
        normalizePhone(data.receiver.phone, sh.destBranch.city.country) ??
        normalizePhone(data.receiver.phone, sh.originBranch.city.country);
      if (!phone) fail(400, "The receiver phone is not right.");
      const oldName = sh.receiverName || sh.receiver.name;
      if (phone !== sh.receiver.phone || data.receiver.name !== oldName) {
        // The customer keeps the newest name (to fill the form next time). Only THIS item gets the new name.
        const c = await tx.customer.upsert({
          where: { phone: phone! },
          create: { phone: phone!, name: data.receiver.name },
          update: { name: data.receiver.name },
        });
        await tx.shipment.update({
          where: { id: sh.id },
          data: { receiverId: c.id, receiverName: data.receiver.name },
        });
        before.receiver = { name: oldName, phone: sh.receiver.phone };
        after.receiver = { name: data.receiver.name, phone: c.phone };
      }
    }
    if (data.destBranchId && data.destBranchId !== sh.destBranchId) {
      const b = await tx.branch.findUnique({ where: { id: data.destBranchId } });
      if (!b || !b.active) fail(400, "This pickup branch is not open.");
      if (b!.cityId !== sh.toCityId)
        fail(400, "You can only pick another branch in the same city. To change the city, cancel and save again.");
      await tx.shipment.update({ where: { id: sh.id }, data: { destBranchId: b!.id } });
      before.destBranch = sh.destBranch.name;
      after.destBranch = b!.name;
    }
    if (data.note !== undefined && data.note !== sh.note) {
      await tx.shipment.update({ where: { id: sh.id }, data: { note: data.note } });
      before.note = sh.note;
      after.note = data.note;
    }
    for (const b of data.boxes ?? []) {
      const old = sh.boxes.find((x) => x.id === b.id);
      if (!old) continue;
      if (
        old.description !== b.description ||
        Number(old.declaredValue) !== b.declaredValue ||
        (b.photoUrl !== undefined && b.photoUrl !== old.photoUrl)
      ) {
        await tx.box.update({
          where: { id: b.id },
          data: {
            description: b.description,
            declaredValue: b.declaredValue,
            photoUrl: b.photoUrl === undefined ? undefined : b.photoUrl,
          },
        });
        const hits = old.description !== b.description ? forbiddenHits(b.description, forbidden) : [];
        if (hits.length) newWarnings.push(`Box ${old.number} may be a forbidden item: ${hits.join(", ")}.`);
        before[`box${old.number}`] = { description: old.description, declaredValue: Number(old.declaredValue) };
        after[`box${old.number}`] = { description: b.description, declaredValue: b.declaredValue };
      }
    }
    const add = newWarnings.filter((w) => !sh.warnings.includes(w));
    if (add.length) await tx.shipment.update({ where: { id: sh.id }, data: { warnings: [...sh.warnings, ...add] } });
  });
  if (Object.keys(after).length)
    await logActivity({
      user,
      action: "shipment.update",
      entity: "shipment",
      entityId: sh.id,
      summary: `Changed ${sh.code}: ${Object.keys(after).join(", ")}`,
      before,
      after,
      branchId: sh.originBranchId,
    });
  const fresh = await loadShipment(sh.id);
  return { shipment: publicShipment(fresh!), canEdit: can(user, "shipments.edit"), warnings: newWarnings };
});
