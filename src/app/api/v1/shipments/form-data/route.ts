import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { vatPercentOf } from "@/lib/tax";
import { getFeatures } from "@/lib/features";
import { activeTags } from "@/modules/shipments/tags";

/** A saved choice (prefs) that should be text. Anything else counts as not saved. */
const text = (v: unknown) => (typeof v === "string" ? v : null);

// Everything the counter form needs, in one call (fast).
export const GET = route({ perm: "shipments.create" }, async ({ user }) => {
  const [branches, categories, paymentTypes, s, features, supplies, tags] = await Promise.all([
    db.branch.findMany({
      where: { active: true, city: { active: true, country: { active: true } } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        cityId: true,
        address: true,
        city: {
          select: {
            id: true,
            name: true,
            code: true,
            country: {
              select: {
                id: true,
                name: true,
                currencies: true,
                phoneCode: true,
                phoneLength: true,
                phoneLengthMax: true,
              },
            },
          },
        },
      },
    }),
    db.category.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    db.paymentType.findMany({ where: { active: true }, orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    getSettings(),
    getFeatures(),
    db.supplyItem.findMany({
      where: { active: true, kind: "SHIPMENT" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true },
    }),
    activeTags(),
  ]);
  return {
    branches,
    categories,
    tags, // item tags: what is inside the box
    paymentTypes,
    forbiddenItems: s.forbiddenItems,
    maxWeightKg: s.maxWeightKg,
    prefs: { lastDestCityId: text(user.prefs.lastDestCityId), lastDestBranchId: text(user.prefs.lastDestBranchId) },
    myBranchId: user.branchId,
    discounts: features.discounts && (user.isSuperAdmin || user.permissions.includes("shipments.discount")),
    photos: features.item_photos,
    // The VAT % of each sending country (0 = no VAT), for the live price.
    vat: Object.fromEntries(branches.map((b) => [b.city.country.id, vatPercentOf(s.tax, b.city.country.id)])),
    // Loyalty rewards: the counter shows the customer's count and the discount. canRemove = may set it to 0.
    loyalty: { on: s.loyalty.on, canRemove: user.isSuperAdmin || user.permissions.includes("loyalty.remove") },
    // Branch supplies used to pack (null = feature off). The last ones used are filled in.
    supplies: features.supplies ? supplies : null,
    // Saved by the shipment save as [{ itemId, qty }].
    lastSupplies: Array.isArray(user.prefs.lastSupplies)
      ? (user.prefs.lastSupplies as { itemId: string; qty: number }[])
      : [],
  };
});
