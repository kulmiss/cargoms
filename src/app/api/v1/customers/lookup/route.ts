import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { isOn } from "@/lib/features";
import { getLoyalty, loyaltyInfo } from "@/modules/loyalty/service";

// Typing a phone fills in the customer's name.
// ?role=sender also gives the loyalty numbers (how many shipments, is a discount ready).
export const GET = route({ perm: "shipments.create" }, async ({ req }) => {
  const q = query(req);
  const phone = q.get("phone") ?? "";
  const branchId = q.get("branchId");
  const asSender = q.get("role") === "sender";
  const [names, loyalty] = await Promise.all([isOn("customers"), asSender ? getLoyalty() : null]);
  if (!names && !loyalty?.on) return { customer: null };
  const countries = branchId
    ? [
        (await db.branch.findUnique({ where: { id: branchId }, include: { city: { include: { country: true } } } }))
          ?.city.country,
      ].filter(Boolean)
    : await db.country.findMany();
  for (const c of countries) {
    const p = normalizePhone(phone, c!);
    if (p) {
      const found = await db.customer.findUnique({
        where: { phone: p },
        select: { id: true, name: true, phone: true, loyaltyCount: true, loyaltyUsed: true },
      });
      const info = loyalty?.on ? loyaltyInfo(loyalty, found ?? { loyaltyCount: 0, loyaltyUsed: 0 }) : null;
      const customer = found && names ? { id: found.id, name: found.name, phone: found.phone } : null;
      return { customer, phone: p, ...(info ? { loyalty: info } : {}) };
    }
  }
  return { customer: null, phone: null };
});
