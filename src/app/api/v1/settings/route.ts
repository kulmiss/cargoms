import { z } from "zod";
import { route, body } from "@/lib/api";
import { getSettings, saveSetting, DEFAULT_SETTINGS, type SettingKey } from "@/lib/settings";
import { logActivity } from "@/lib/activity";

export const GET = route({ perm: "settings.manage" }, async () => ({ settings: await getSettings(), defaults: DEFAULT_SETTINGS }));

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must look like #2563eb.");
const Schema = z.object({
  branding: z.object({ name: z.string().min(1, "Please type the company name.").max(40), slogan: z.string().max(80), logoUrl: z.string(), loginImageUrl: z.string(), brandColor: color }).optional(),
  messageTexts: z.object({ savedSender: z.string().min(5), savedReceiver: z.string().min(5), ready: z.string().min(5), pickedUp: z.string().min(5), resetCode: z.string().includes("{code}", { message: "The reset message must have {code} in it." }) }).optional(),
  forbiddenItems: z.array(z.string().min(1)).optional(),
  maxWeightKg: z.number().positive().max(10000).optional(),
  notPickedUpDays: z.number().int().min(1).max(365).optional(),
  idleLogoutMinutes: z.number().int().min(0).max(24 * 60).optional(),
  calendar: z.enum(["gregorian", "ethiopian"]).optional(),
  lateFactor: z.number().min(1).max(10).optional(),
  messageCost: z.record(z.string(), z.number().min(0)).optional(),
});

export const PATCH = route({ perm: "settings.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const before = await getSettings();
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    const key = k as SettingKey;
    if (JSON.stringify(before[key]) === JSON.stringify(v)) continue;
    await saveSetting(key, v as never);
    await logActivity({ user, action: "settings.update", entity: "setting", entityId: key, summary: `Changed setting: ${key}`, before: before[key], after: v, branchId: null });
  }
  return { settings: await getSettings() };
});
