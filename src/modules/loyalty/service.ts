import type { Prisma } from "@prisma/client";
import { fail } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { can, type CurrentUser } from "@/lib/auth";
import { levelFor, loyaltyDiscount, nextReward, nextRewardAt, type LoyaltySettings } from "@/lib/loyalty";

export async function getLoyalty(): Promise<LoyaltySettings> {
  return (await getSettings()).loyalty;
}

/** What the counter sees for one customer (the sender). */
export function loyaltyInfo(s: LoyaltySettings, c: { loyaltyCount: number; loyaltyUsed: number }) {
  const next = nextReward(s, c.loyaltyCount, c.loyaltyUsed);
  const at = nextRewardAt(s, c.loyaltyCount, c.loyaltyUsed);
  const level = levelFor(s.levels, c.loyaltyCount);
  return {
    on: s.on,
    count: c.loyaltyCount,
    level: level ? { name: level.name, color: level.color } : null,
    // The shipment being saved now:
    no: next.no,
    ready: next.ready,
    percent: next.percent,
    nextLevel: next.level ? { name: next.level.name, color: next.level.color } : null,
    // After the shipment being saved now: how many more until a reward (1 = the one after this one).
    moreAfterThis: at && !next.ready ? at.no - next.no : null,
    morePercent: at && !next.ready ? at.percent : null,
  };
}
export type LoyaltyInfo = ReturnType<typeof loyaltyInfo>;

export type LoyaltyAsk = { expectPercent?: number; remove?: boolean; removeReason?: string };

/**
 * Count a new shipment for the sender, and give the reward when it is ready.
 * Runs inside the save transaction. The +1 locks the customer row, so 2 saves at the same moment
 * get numbers one after the other (never two "10th" shipments).
 */
export async function countNewShipment(
  tx: Prisma.TransactionClient,
  user: CurrentUser,
  senderId: string,
  subtotal: number,
  ask: LoyaltyAsk,
  /** Read BEFORE the transaction (getLoyalty()). Reading it inside would need a second database connection
   * while this one is held: with many saves at once, every connection waited for another one (error after 10 s). */
  s: LoyaltySettings,
) {
  if (!s.on) {
    if (ask.expectPercent) fail(409, "Loyalty rewards were just turned off. Please check the price and save again.");
    if (ask.remove) fail(400, "Loyalty rewards are turned off. There is no loyalty discount to remove.");
    return null;
  }
  const c = await tx.customer.update({
    where: { id: senderId },
    data: { loyaltyCount: { increment: 1 } },
    select: { loyaltyCount: true, loyaltyUsed: true },
  });
  // c.loyaltyCount is now the number of THIS shipment.
  const r = nextReward(s, c.loyaltyCount - 1, c.loyaltyUsed);
  const level = levelFor(s.levels, r.no);
  // The worker saw a price with (or without) the discount. If it changed since then, do not save a different price.
  if (ask.expectPercent !== undefined && ask.expectPercent !== r.percent) {
    fail(
      409,
      r.percent
        ? `This customer now gets a ${r.percent}% loyalty discount. Please check the price and save again.`
        : "The loyalty discount for this customer changed. Please check the price and save again.",
    );
  }
  let removed: string | null = null;
  if (ask.remove) {
    if (!r.ready) fail(400, "This shipment has no loyalty discount to remove.");
    if (!can(user, "loyalty.remove")) fail(403, "You are not allowed to remove the loyalty discount.");
    const reason = (ask.removeReason ?? "").trim();
    if (reason.length < 3) fail(400, "Please write why you remove the loyalty discount.");
    removed = reason;
  }
  // A shipment with no price (0) does not use the reward: the next one gets it.
  const use = r.ready && !removed && subtotal > 0;
  if (use) await tx.customer.update({ where: { id: senderId }, data: { loyaltyUsed: { increment: 1 } } });
  return {
    loyaltyNo: r.no,
    loyaltyLevel: level?.name ?? null,
    loyaltyColor: level?.color ?? null,
    loyaltyPercent: use ? r.percent : 0,
    loyaltyDiscount: use ? loyaltyDiscount(subtotal, r.percent) : 0,
    loyaltyUsed: use,
    loyaltyRemoved: removed,
    loyaltyRemovedBy: removed ? user.name : null,
    readyPercent: r.ready ? r.percent : 0,
  };
}
export type LoyaltyResult = NonNullable<Awaited<ReturnType<typeof countNewShipment>>>;

/** A cancelled shipment does not count. If it used a reward, the reward comes back. Inside the cancel transaction. */
export async function uncountShipment(
  tx: Prisma.TransactionClient,
  sh: { senderId: string; loyaltyNo: number | null; loyaltyUsed: boolean },
) {
  if (sh.loyaltyNo == null) return; // never counted (saved while loyalty was off, or before it existed)
  await tx.$executeRaw`UPDATE "Customer" SET "loyaltyCount" = GREATEST("loyaltyCount" - 1, 0), "loyaltyUsed" = GREATEST("loyaltyUsed" - ${sh.loyaltyUsed ? 1 : 0}, 0) WHERE id = ${sh.senderId}`;
}
