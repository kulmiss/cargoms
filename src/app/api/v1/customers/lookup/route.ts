import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import type { CurrentUser } from "@/lib/auth";
import { shipmentScope } from "@/modules/shipments/service";
import { isOn } from "@/lib/features";
import { getLoyalty, loyaltyInfo } from "@/modules/loyalty/service";

// Typing a phone fills in the customer's name.
// ?role=sender also gives the loyalty numbers (how many shipments, is a discount ready).
export const GET = route({ perm: "shipments.create" }, async ({ req, user }) => {
  const q = query(req);
  const phone = q.get("phone") ?? "";
  const branchId = q.get("branchId");
  const asSender = q.get("role") === "sender";
  const [names, loyalty] = await Promise.all([isOn("customers"), asSender ? getLoyalty() : null]);
  if (!names && !loyalty?.on) return { customer: null, receivers: [] };
  const countries = branchId
    ? [
        (await db.branch.findUnique({ where: { id: branchId }, include: { city: { include: { country: true } } } }))
          ?.city.country,
      ].filter(Boolean)
    : // My own country first. The database gives no fixed order: after a country was changed, "09..." was read
      // with the rules of another country and the customer was not found.
      (await db.country.findMany({ orderBy: { name: "asc" } })).sort(
        (a, b) => Number(b.id === user.countryId) - Number(a.id === user.countryId),
      );
  for (const c of countries) {
    const p = normalizePhone(phone, c!);
    if (p) {
      const found = await db.customer.findUnique({
        where: { phone: p },
        select: { id: true, name: true, phone: true, loyaltyCount: true, loyaltyUsed: true },
      });
      const info = loyalty?.on ? loyaltyInfo(loyalty, found ?? { loyaltyCount: 0, loyaltyUsed: 0 }) : null;
      const customer = found && names ? { id: found.id, name: found.name, phone: found.phone } : null;
      const receivers = asSender && customer ? await lastReceivers(user, customer.id) : [];
      return { customer, phone: p, receivers, ...(info ? { loyalty: info } : {}) };
    }
  }
  return { customer: null, phone: null, receivers: [] };
});

/** The last 4 different receivers of this sender (person + pickup branch). Only from items this worker may see. */
async function lastReceivers(user: CurrentUser, senderId: string) {
  const rows = await db.shipment.findMany({
    where: { AND: [shipmentScope(user), { senderId, returnOfId: null, status: { not: "CANCELLED" } }] },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      destBranchId: true,
      receiverName: true,
      destBranch: { select: { name: true } },
      receiver: { select: { name: true, phone: true } },
    },
  });
  const out: { phone: string; name: string; destBranchId: string; branchName: string }[] = [];
  for (const r of rows) {
    if (out.some((x) => x.phone === r.receiver.phone && x.destBranchId === r.destBranchId)) continue;
    out.push({
      phone: r.receiver.phone,
      name: r.receiverName || r.receiver.name,
      destBranchId: r.destBranchId,
      branchName: r.destBranch.name,
    });
    if (out.length === 4) break;
  }
  return out;
}
