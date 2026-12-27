import { db } from "./db";
import { FEATURES, FEATURE_MAP, dependentsOf, neededBy } from "@/modules/registry";

// Feature switches are read often, so we keep a copy for a very short time.
// Changes show at once on this server (we clear the copy on change).
// One copy for the whole app (pages and API load their own copy of this file).
const store = globalThis as unknown as { __cargomsFeatures?: { at: number; map: Record<string, boolean> } | null };
const TTL = 3000;

export async function getFeatures(): Promise<Record<string, boolean>> {
  const cache = store.__cargomsFeatures;
  if (cache && Date.now() - cache.at < TTL) return cache.map;
  const rows = await db.featureSwitch.findMany();
  const saved = Object.fromEntries(rows.map((r) => [r.key, r.enabled]));
  const map: Record<string, boolean> = {};
  for (const f of FEATURES) {
    map[f.key] = f.core ? true : (saved[f.key] ?? f.defaultOn ?? true);
  }
  // A feature is off if something it needs is off.
  for (const f of FEATURES) if (map[f.key] && neededBy(f.key).some((n) => !map[n])) map[f.key] = false;
  store.__cargomsFeatures = { at: Date.now(), map };
  return map;
}

/** The answer to the driver app when its switch is off. */
export const DRIVER_APP_OFF = "The driver app is turned off. Please use the website, or ask your manager.";

export async function isOn(key: string) {
  return (await getFeatures())[key] ?? false;
}

export function clearFeatureCache() {
  store.__cargomsFeatures = null;
}

/** What else changes if we switch `key` to `enabled`. */
export async function planSwitch(key: string, enabled: boolean) {
  const f = FEATURE_MAP[key];
  if (!f) throw new Error("Unknown feature");
  if (f.core) return { blocked: true, also: [] as string[] };
  const now = await getFeatures();
  const also = enabled ? neededBy(key).filter((k) => !now[k]) : dependentsOf(key).filter((k) => now[k]);
  return { blocked: false, also };
}

export async function applySwitch(key: string, enabled: boolean, user: { id: string; name: string }, note = "") {
  const plan = await planSwitch(key, enabled);
  if (plan.blocked) throw new Error("This is a main feature. It is always ON.");
  const keys = [key, ...plan.also];
  await db.$transaction([
    ...keys.map((k) =>
      db.featureSwitch.upsert({
        where: { key: k },
        create: { key: k, enabled, updatedBy: user.name },
        update: { enabled, updatedBy: user.name },
      }),
    ),
    ...keys.map((k) =>
      db.featureSwitchChange.create({
        data: {
          key: k,
          enabled,
          userId: user.id,
          userName: user.name,
          note: k === key ? note : `Changed together with ${FEATURE_MAP[key].name}`,
        },
      }),
    ),
  ]);
  clearFeatureCache();
  return keys;
}
