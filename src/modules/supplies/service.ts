// Branch supplies: bags, tape, sticker paper... Only counts, no prices.
// Every change of a count goes through changeCount(), so the history (SupplyMove) is always right.
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addAlert } from "@/lib/alerts";
import { fail } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth";

export type MoveKind = "GOT" | "USED" | "USED_HAND" | "COUNTED";

/** Two kinds of supplies. Per shipment: the worker picks it on the shipment form (bags). By hand: the manager presses "Use" (tape, pens). */
export const ITEM_KINDS = ["SHIPMENT", "HAND"] as const;

/** A list of things and how many, like [{ itemId, qty: 5 }]. The same thing twice is added together. */
export const LinesSchema = z
  .array(
    z.object({
      itemId: z.string().min(1),
      qty: z.coerce
        .number()
        .int("Please type whole numbers.")
        .min(1, "Each number must be 1 or more.")
        .max(100000, "This number is too big."),
    }),
  )
  .max(50, "Too many lines (50 max).");

/** One supply on the list (bags, tape...). */
export const ItemSchema = z.object({
  name: z.string().trim().min(2, "Please type the name.").max(60, "The name is too long (60 letters max)."),
  kind: z.enum(ITEM_KINDS, { message: "Please pick how this is used: per shipment or by hand." }),
  unit: z
    .string()
    .trim()
    .min(1, "Please type the unit, like piece or roll.")
    .max(20, "The unit is too long (20 letters max)."),
  lowAt: z.coerce
    .number()
    .int("Please type a whole number.")
    .min(0, "The alert number cannot be below 0.")
    .max(100000, "The alert number is too big."),
  active: z.boolean(),
});
/** Changes to one supply: send only what changes. */
export const ItemPatchSchema = ItemSchema.partial();
/** A new supply. */
export const NewItemSchema = ItemSchema.extend({
  kind: ItemSchema.shape.kind.default("SHIPMENT"),
  unit: ItemSchema.shape.unit.default("piece"),
  active: z.boolean().default(true),
});

export function mergeLines(lines: { itemId: string; qty: number }[]) {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.itemId, (m.get(l.itemId) ?? 0) + l.qty);
  // Always the same order (by id): two shipments that lock the same counts then wait for each other
  // in line, instead of each holding one and waiting for the other (a "deadlock", which fails both).
  return [...m]
    .map(([itemId, qty]) => ({ itemId, qty }))
    .sort((x, y) => (x.itemId < y.itemId ? -1 : x.itemId > y.itemId ? 1 : 0));
}

/** Check that every thing in the list exists and is in use. Returns the things by id. */
export async function loadItems(ids: string[], tx: Prisma.TransactionClient = db, onlyKind?: "SHIPMENT" | "HAND") {
  const items = await tx.supplyItem.findMany({ where: { id: { in: ids } } });
  const map = new Map(items.map((i) => [i.id, i]));
  for (const id of ids) {
    const it = map.get(id);
    if (!it) fail(400, "A supply you picked does not exist any more. Please open the page again.");
    if (!it!.active) fail(400, `"${it!.name}" is not used any more. Please take it off the list.`);
    if (onlyKind === "SHIPMENT" && it!.kind !== "SHIPMENT")
      fail(400, `"${it!.name}" is used by hand, not per shipment. Please take it off the shipment.`);
    if (onlyKind === "HAND" && it!.kind !== "HAND")
      fail(
        400,
        `"${it!.name}" is used per shipment. Shipments take it off by themselves. Use "Count again" to fix the number.`,
      );
  }
  return map;
}

type Change = {
  itemId: string;
  branchId: string;
  kind: MoveKind;
  /** + or - for GOT, USED, USED_HAND. For COUNTED: the new real count. */
  qty: number;
  reason?: string;
  shipmentId?: string;
  sendId?: string;
  user: Pick<CurrentUser, "id" | "name"> | null;
};

/**
 * Change one count, inside a database transaction. The row is locked, so two changes
 * at the same moment never lose each other. Returns the count before and after.
 */
export async function changeCount(tx: Prisma.TransactionClient, c: Change) {
  await tx.$executeRaw`INSERT INTO "SupplyStock" ("itemId", "branchId", "count", "updatedAt") VALUES (${c.itemId}, ${c.branchId}, 0, now()) ON CONFLICT DO NOTHING`;
  const [row] = await tx.$queryRaw<
    { count: number }[]
  >`SELECT "count" FROM "SupplyStock" WHERE "itemId" = ${c.itemId} AND "branchId" = ${c.branchId} FOR UPDATE`;
  const before = row.count;
  const after = c.kind === "COUNTED" ? c.qty : before + c.qty;
  const delta = after - before;
  await tx.supplyStock.update({
    where: { itemId_branchId: { itemId: c.itemId, branchId: c.branchId } },
    data: { count: after },
  });
  await tx.supplyMove.create({
    data: {
      itemId: c.itemId,
      branchId: c.branchId,
      kind: c.kind,
      qty: delta,
      countAfter: after,
      reason: c.reason ?? "",
      shipmentId: c.shipmentId ?? null,
      sendId: c.sendId ?? null,
      userId: c.user?.id ?? null,
      userName: c.user?.name ?? "System",
    },
  });
  return { itemId: c.itemId, branchId: c.branchId, before, after };
}

/** After counts went down: tell the branch manager and the owner when a thing is low (once a day per thing and branch). */
export async function alertLow(changes: { itemId: string; branchId: string; before: number; after: number }[]) {
  const low = changes.filter((c) => c.after < c.before);
  if (!low.length) return;
  const [items, branches] = await Promise.all([
    db.supplyItem.findMany({ where: { id: { in: low.map((c) => c.itemId) } } }),
    db.branch.findMany({ where: { id: { in: low.map((c) => c.branchId) } }, select: { id: true, name: true } }),
  ]);
  for (const c of low) {
    const it = items.find((i) => i.id === c.itemId);
    const br = branches.find((b) => b.id === c.branchId);
    if (!it || !br) continue;
    if (c.after < 0) {
      await addAlert({
        type: "supply_wrong",
        level: "danger",
        title: `${br.name}: ${it.name} count is below 0`,
        body: `The system says ${c.after}. Please count again and fix the number.`,
        link: "/supplies",
        branchId: c.branchId,
        permission: "supplies.alerts",
        key: `supply_wrong:${c.branchId}:${c.itemId}`,
        onceHours: 24,
      });
    } else if (c.after < it.lowAt) {
      await addAlert({
        type: "supply_low",
        level: "warn",
        title: `${br.name}: only ${c.after} ${it.name} left`,
        body: `Alert number is ${it.lowAt}. Press \"Ask for supplies\" to get more.`,
        link: "/supplies",
        branchId: c.branchId,
        permission: "supplies.alerts",
        key: `supply_low:${c.branchId}:${c.itemId}`,
        onceHours: 24,
      });
    }
  }
}

/** Use supplies for a new shipment (inside the shipment transaction). Stock may go below 0: we never stop a customer. */
export async function takeForShipment(
  tx: Prisma.TransactionClient,
  user: CurrentUser,
  branchId: string,
  shipmentId: string,
  code: string,
  lines: { itemId: string; qty: number }[],
) {
  const merged = mergeLines(lines);
  if (!merged.length) return [];
  await loadItems(
    merged.map((l) => l.itemId),
    tx,
    "SHIPMENT",
  );
  const out = [];
  for (const l of merged)
    out.push(
      await changeCount(tx, { itemId: l.itemId, branchId, kind: "USED", qty: -l.qty, reason: code, shipmentId, user }),
    );
  return out;
}

/** Lines saved as JSON, read back safely. */
export function readLines(v: Prisma.JsonValue): { itemId: string; qty: number; got?: number }[] {
  return Array.isArray(v) ? (v as { itemId: string; qty: number; got?: number }[]) : [];
}
