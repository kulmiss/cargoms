import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { getFeatures } from "@/lib/features";

// Everything the counter form needs, in one call (fast).
export const GET = route({ perm: "shipments.create" }, async ({ user }) => {
  const [branches, categories, paymentTypes, s, features] = await Promise.all([
    db.branch.findMany({ where: { active: true, city: { active: true, country: { active: true } } }, orderBy: { name: "asc" }, select: { id: true, name: true, cityId: true, address: true, city: { select: { id: true, name: true, code: true, country: { select: { id: true, name: true, currencies: true, phoneCode: true, phoneLength: true } } } } } }),
    db.category.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    db.paymentType.findMany({ where: { active: true }, orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    getSettings(),
    getFeatures(),
  ]);
  return {
    branches,
    categories,
    paymentTypes,
    forbiddenItems: s.forbiddenItems,
    maxWeightKg: s.maxWeightKg,
    prefs: { lastDestCityId: user.prefs.lastDestCityId ?? null, lastDestBranchId: user.prefs.lastDestBranchId ?? null },
    myBranchId: user.branchId,
    discounts: features.discounts && (user.isSuperAdmin || user.permissions.includes("shipments.discount")),
    photos: features.item_photos,
  };
});
