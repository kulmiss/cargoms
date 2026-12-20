import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { FEATURES, FEATURE_MAP, neededBy } from "@/modules/registry";
import { getFeatures, planSwitch, applySwitch } from "@/lib/features";
import { logActivity } from "@/lib/activity";

export const GET = route({ perm: "features.manage" }, async () => {
  const map = await getFeatures();
  return { features: FEATURES.map((f) => ({ ...f, enabled: map[f.key], needsAll: neededBy(f.key) })) };
});

const Schema = z.object({
  key: z.string(),
  enabled: z.boolean(),
  confirm: z.boolean().default(false),
  note: z.string().default(""),
});

// Step 1 (confirm=false): we say what else will change.
// Step 2 (confirm=true): we make the change. It works at once.
export const POST = route({ perm: "features.manage" }, async ({ req, user }) => {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can turn features on or off.");
  const { key, enabled, confirm, note } = await body(req, Schema);
  if (!Object.hasOwn(FEATURE_MAP, key)) fail(404, "Unknown feature.");
  const plan = await planSwitch(key, enabled);
  if (plan.blocked) fail(400, "This is a main feature. It is always ON.");
  if (!confirm) return { plan: { also: plan.also.map((k) => ({ key: k, name: FEATURE_MAP[k].name })) } };
  const changed = await applySwitch(key, enabled, user, note);
  await logActivity({
    user,
    action: enabled ? "feature.on" : "feature.off",
    entity: "feature",
    entityId: key,
    summary: `Turned ${enabled ? "ON" : "OFF"}: ${changed.map((k) => FEATURE_MAP[k].name).join(", ")}`,
    after: { changed, enabled },
    branchId: null,
  });
  return { changed, features: await getFeatures() };
});
