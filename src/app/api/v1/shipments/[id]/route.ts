import { z } from "zod";
import type { Box } from "@prisma/client";
import { toNum } from "@/lib/money";
import { insideText, sameTags } from "@/lib/item-tag";
import { activeTags } from "@/modules/shipments/tags";
import { money, personName, photoUrl } from "@/lib/limits";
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
import { emailRefund } from "@/modules/email/alerts";
import { addAlert } from "@/lib/alerts";
import { notifyReceiverSaved, notifyReturn, notifySaved } from "@/modules/messages/notify";
import { BoxSchema } from "@/modules/shipments/schema";
import { changeBoxPrices, readPricing, type PriceChange } from "@/modules/shipments/reprice";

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
        tagIds: BoxSchema.shape.tagIds.removeDefault().optional(), // not sent = they stay the same
        description: BoxSchema.shape.description,
        declaredValue: money("The value"),
        photoUrl: photoUrl(),
        // These two change the price. Only a branch manager can change them (see changeBoxPrices).
        categoryId: z.string().optional(),
        weightKg: BoxSchema.shape.weightKg,
      }),
    )
    .optional(),
  // The new total the worker saw. The save stops if the real one is different (prices just changed).
  expectTotal: z.number().optional(),
  // "Sender pays" and the new price is higher: how the sender pays the rest now.
  payment: z.object({ paymentTypeId: z.string().min(1), proofUrl: photoUrl() }).optional(),
  // What the worker saw when the window opened. If a coworker changed the same thing since then, the save stops.
  // Before, the second save quietly wiped the change of the first one.
  seen: z
    .object({
      receiver: z.object({ phone: z.string(), name: z.string() }).optional(),
      destBranchId: z.string().optional(),
      note: z.string().optional(),
      boxes: z
        .array(
          z.object({
            id: z.string(),
            tagIds: z.array(z.string()).optional(),
            description: z.string(),
            declaredValue: z.number(),
            photoUrl: z.string().nullable(),
            categoryId: z.string(),
            weightKg: z.number().nullable(),
          }),
        )
        .optional(),
    })
    .optional(),
});

/** The things that are different now from what this worker saw. Only what the worker wants to change is sent. */
function changedByOthers(
  seen: z.infer<typeof Schema>["seen"],
  now: {
    note: string;
    destBranchId: string;
    receiverName: string;
    receiver: { name: string; phone: string };
    boxes: Box[];
  },
) {
  const out: string[] = [];
  if (!seen) return out;
  const name = now.receiverName || now.receiver.name;
  if (seen.receiver && (seen.receiver.phone !== now.receiver.phone || seen.receiver.name !== name))
    out.push("the receiver");
  if (seen.destBranchId !== undefined && seen.destBranchId !== now.destBranchId) out.push("the pickup branch");
  if (seen.note !== undefined && seen.note !== now.note) out.push("the note");
  for (const b of seen.boxes ?? []) {
    const n = now.boxes.find((x) => x.id === b.id);
    if (
      n &&
      ((b.tagIds !== undefined && !sameTags(n.tagIds, b.tagIds)) ||
        n.description !== b.description ||
        toNum(n.declaredValue) !== b.declaredValue ||
        n.photoUrl !== b.photoUrl ||
        n.categoryId !== b.categoryId ||
        (n.weightKg == null ? null : toNum(n.weightKg)) !== b.weightKg)
    )
      out.push(`box ${n.number}`);
  }
  return out;
}

// Workers can change a shipment until it leaves for the airport.
// A branch manager can also fix the category and weight (the price changes). To change the city: cancel and save again.
export const PATCH = route({ perm: "shipments.edit" }, async ({ req, user, params }) => {
  const data = await body(req, Schema);
  const s = await loadShipment(params.id);
  if (!s || !canSeeBranch(user, s.originBranchId)) fail(404, "Shipment not found.");
  const sh = s!;
  const stop = (status: string, out: boolean) => {
    if (status === "CANCELLED") fail(400, "This shipment was cancelled. It cannot be changed now.");
    if (!isEditable(status) || out) fail(400, "This shipment has left the branch. It cannot be changed now.");
  };
  stop(
    sh.status,
    sh.boxes.some((b) => b.airportOutAt),
  );
  const before: Record<string, unknown> = {},
    after: Record<string, unknown> = {};
  // A changed "what is inside" is checked for forbidden items, the same as a new item.
  const forbidden = (await getSettings()).forbiddenItems;
  const newWarnings: string[] = [];
  // The item tags of each changed box. A tag that is turned off now can stay on the box.
  const tags = await activeTags();
  const tagsFor = (b: { tagIds?: string[]; description: string }, old: Box) => {
    const ids = [...new Set(b.tagIds ?? old.tagIds)];
    const names = ids.map((id) => {
      const saved = old.tagIds.indexOf(id);
      return saved >= 0 ? old.tagNames[saved] : tags.find((t) => t.id === id)?.name;
    });
    const bad = names.includes(undefined) || (!ids.length && (old.tagIds.length > 0 || !b.description));
    if (bad) fail(400, `Box ${old.number}: please pick what is inside.`, "tagIds");
    return { tagIds: ids, tagNames: names as string[] };
  };
  // Read before the transaction: inside it, only "tx" may use the database (see createShipment).
  const pricing = await readPricing(user, sh, data.boxes ?? [], data.payment);
  let priced: PriceChange | null = null;
  let newPhone = false;
  let newBranch = false;
  await db.$transaction(async (tx) => {
    // Lock the item and check again: the batch may be given to the airline at this same moment.
    await tx.$executeRaw`SELECT id FROM "Shipment" WHERE id = ${sh.id} FOR UPDATE`;
    const now = await tx.shipment.findUniqueOrThrow({
      where: { id: sh.id },
      select: {
        status: true,
        note: true,
        destBranchId: true,
        receiverName: true,
        receiver: { select: { name: true, phone: true } },
        boxes: true,
      },
    });
    stop(
      now.status,
      now.boxes.some((b) => b.airportOutAt),
    );
    const other = changedByOthers(data.seen, now);
    if (other.length)
      fail(
        409,
        `A coworker just changed this: ${other.join(", ")}. Nothing was saved yet. Please look at the form, then press Save again.`,
      );
    if (data.receiver) {
      // The phone that is saved already is always fine. The rule for phones of that country may be newer than the item.
      const phone =
        data.receiver.phone === sh.receiver.phone
          ? sh.receiver.phone
          : (normalizePhone(data.receiver.phone, sh.destBranch.city.country) ??
            normalizePhone(data.receiver.phone, sh.originBranch.city.country));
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
        newPhone = c.phone !== sh.receiver.phone;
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
      newBranch = true;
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
      const picked = tagsFor(b, old);
      if (
        !sameTags(old.tagIds, picked.tagIds) ||
        old.description !== b.description ||
        Number(old.declaredValue) !== b.declaredValue ||
        (b.photoUrl !== undefined && b.photoUrl !== old.photoUrl)
      ) {
        await tx.box.update({
          where: { id: b.id },
          data: {
            ...picked,
            description: b.description,
            declaredValue: b.declaredValue,
            photoUrl: b.photoUrl === undefined ? undefined : b.photoUrl,
          },
        });
        const hits = old.description !== b.description ? forbiddenHits(b.description, forbidden) : [];
        if (hits.length) newWarnings.push(`Box ${old.number} may be a forbidden item: ${hits.join(", ")}.`);
        before[`box${old.number}`] = { inside: insideText(old), declaredValue: Number(old.declaredValue) };
        after[`box${old.number}`] = {
          inside: insideText({ ...picked, description: b.description }),
          declaredValue: b.declaredValue,
        };
      }
    }
    if (pricing) {
      priced = await changeBoxPrices(tx, user, sh, data.boxes ?? [], pricing, data.expectTotal);
      if (priced) {
        Object.assign(before, priced.before);
        Object.assign(after, priced.after);
      }
    }
    const add = newWarnings.filter((w) => !sh.warnings.includes(w));
    // A changed weight replaces the old "over the max weight" warning of that box.
    const p = priced as PriceChange | null;
    const kept = p ? sh.warnings.filter((w) => !p.dropWarnings.some((d) => w.startsWith(d))) : sh.warnings;
    const warnings = [...kept, ...add, ...(p?.warnings ?? [])];
    if (warnings.join("|") !== sh.warnings.join("|"))
      await tx.shipment.update({ where: { id: sh.id }, data: { warnings } });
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
  // The first messages said another pickup branch: both people get the right one. Before, nobody was told.
  // A trip back is not a new item: only the person who gets it back hears that it comes back, and where.
  if (sh.returnOfId) {
    if (newBranch || newPhone) void notifyReturn(sh.id).catch((e) => console.error("notify trip back", e));
  } else if (newBranch) void notifySaved(sh.id).catch((e) => console.error("notify new branch", e));
  else if (newPhone && fresh!.receiver.phone !== sh.sender.phone)
    void notifyReceiverSaved(sh.id).catch((e) => console.error("notify new receiver", e));
  const p = priced as PriceChange | null;
  if (p?.refund) {
    await addAlert({
      type: "refund",
      level: "warn",
      title: `Refund asked: ${sh.code}`,
      body: `The price is now lower. ${p.refund} ${sh.currency} should go back to the customer. Please say yes or no.`,
      link: `/requests?answer=${p.refundId}`,
      permission: "requests.decide",
    });
    if (p.refundId) emailRefund(p.refundId);
  }
  return {
    shipment: publicShipment(fresh!),
    canEdit: can(user, "shipments.edit"),
    warnings: [...newWarnings, ...(p?.warnings ?? [])],
    // What happened with the money: "took" more now, or a "refund" question for the owner.
    price: p ? { oldTotal: p.oldTotal, total: p.total, took: p.took, refund: p.refund } : null,
  };
});
