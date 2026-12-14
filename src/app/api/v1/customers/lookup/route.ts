import { route, query } from "@/lib/api";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { isOn } from "@/lib/features";

// Typing a phone fills in the customer's name.
export const GET = route({ perm: "shipments.create" }, async ({ req }) => {
  if (!(await isOn("customers"))) return { customer: null };
  const q = query(req);
  const phone = q.get("phone") ?? "";
  const branchId = q.get("branchId");
  const countries = branchId
    ? [(await db.branch.findUnique({ where: { id: branchId }, include: { city: { include: { country: true } } } }))?.city.country].filter(Boolean)
    : await db.country.findMany();
  for (const c of countries) {
    const p = normalizePhone(phone, c!);
    if (p) {
      const customer = await db.customer.findUnique({ where: { phone: p }, select: { id: true, name: true, phone: true } });
      if (customer) return { customer, phone: p };
      return { customer: null, phone: p };
    }
  }
  return { customer: null, phone: null };
});
