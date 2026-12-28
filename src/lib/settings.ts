import { db } from "./db";
import { FALLBACK_COMPANY_NAME, companyName } from "./company";
import { DEFAULT_DECORATION, type DecorationSetting } from "./decorations";
import { DEFAULT_LOYALTY, type LoyaltySettings } from "./loyalty";
import type { TaxSettings } from "./tax";
import { DEFAULT_WEBSITE } from "./website";

export { FALLBACK_COMPANY_NAME, companyName };

// All settings with their starting values.
export const DEFAULT_SETTINGS = {
  branding: {
    name: FALLBACK_COMPANY_NAME,
    slogan: "Fast and safe cargo between branches",
    logoUrl: "" as string,
    loginImageUrl: "" as string,
    brandColor: "#2563eb",
  },
  messageTexts: {
    savedSender: "{company}: Your item {code} is saved. Pick up at {branch}. Track: {link}",
    savedReceiver: "{company}: An item {code} is coming for you. Pick up at {branch}. Track: {link}",
    ready: "{company}: Your item {code} is ready. Come to {branch} with this code and your ID.",
    pickedUp: "{company}: Your item {code} was picked up at {branch}. Thank you!",
    returned: "{company}: Your item is coming back to {branch}. New code: {code}. Track: {link}",
    reminder: "{company}: Your item {code} still waits for you at {branch}. Please bring this code and your ID.",
    resetCode: "{company}: Your code to set a new password is {code}. Do not share it.",
  },
  forbiddenItems: ["Weapons", "Drugs", "Fire or gas", "Cash money", "Batteries (loose)"] as string[],
  maxWeightKg: 50,
  notPickedUpDays: 14,
  reminderDays: 0, // days after "ready" to remind the receiver one time. 0 = off (each message costs money)
  // Daily summary on Telegram (it is free). hour = local hour in Ethiopia, like 20 = 8 in the evening.
  dailySummary: { on: false, hour: 20 },
  // After each good daily backup, on Telegram: message = "the backup worked", file = the locked database file.
  // The file is sent only when the backup has a password (BACKUP_PASSWORD in .env).
  backupOnTelegram: { message: true, file: true },
  // Also send these Watchdog alerts to Telegram: money given back, big discounts, locked accounts.
  watchOnTelegram: true,
  // The accountant gets the monthly money and VAT report by email, and needs no login. Empty = nobody.
  accountantEmail: "",
  idleLogoutMinutes: 30,
  // Login safety. Only the super admin can change it (Settings > Login safety).
  loginLimits: { wrongPasswords: 5, lockMinutes: 60 },
  calendar: "gregorian" as "gregorian" | "ethiopian",
  lateFactor: 1.5, // an item is late when it takes 1.5 times the normal time
  messageCost: { WHATSAPP: 0.01, SMS: 0.05 } as Record<string, number>, // US dollars, used only if Twilio gives no price
  // The customer website: colors, texts and picture (Landing page). Only the super admin can change it.
  website: DEFAULT_WEBSITE,
  // Customer loyalty rewards (Settings > Loyalty). Off until the owner turns it on.
  loyalty: DEFAULT_LOYALTY as LoyaltySettings,
  // TIN and VAT of each country (Settings > TIN and VAT). Empty until someone fills it in.
  tax: {} as TaxSettings,
  // Holiday decorations. Only the super admin can change it (Settings > Decorations).
  decoration: DEFAULT_DECORATION as DecorationSetting,
};

export type Settings = typeof DEFAULT_SETTINGS;
export type SettingKey = keyof Settings;

// One copy for the whole app (pages and API load their own copy of this file), so a change shows everywhere at once.
const store = globalThis as unknown as { __cargomsSettings?: { at: number; value: Settings } | null };

export async function getSettings(): Promise<Settings> {
  const cache = store.__cargomsSettings;
  if (cache && Date.now() - cache.at < 5000) return cache.value;
  const rows = await db.setting.findMany();
  const value = structuredClone(DEFAULT_SETTINGS) as Settings;
  for (const r of rows) {
    const k = r.key as SettingKey;
    if (k in value) {
      const def = (DEFAULT_SETTINGS as Record<string, unknown>)[k];
      (value as Record<string, unknown>)[k] =
        def && typeof def === "object" && !Array.isArray(def)
          ? { ...(def as object), ...(r.value as object) }
          : r.value;
    }
  }
  // Never show an empty company name.
  value.branding = { ...value.branding, name: companyName(value.branding.name) };
  store.__cargomsSettings = { at: Date.now(), value };
  return value;
}

export async function saveSetting<K extends SettingKey>(key: K, value: Settings[K]) {
  await db.setting.upsert({
    where: { key },
    create: { key, value: value as never },
    update: { value: value as never },
  });
  store.__cargomsSettings = null;
}

/**
 * Changes a setting that has many parts (one for each country). change = gets the newest value and gives the new one.
 * Two people who save at the same moment wait for each other, so both changes stay.
 */
export async function changeSetting<K extends SettingKey>(key: K, change: (now: Settings[K]) => Settings[K]) {
  const value = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`setting:${key}`}))`;
    const row = await tx.setting.findUnique({ where: { key } });
    const next = change((row?.value ?? DEFAULT_SETTINGS[key]) as Settings[K]);
    await tx.setting.upsert({
      where: { key },
      create: { key, value: next as never },
      update: { value: next as never },
    });
    return next;
  });
  store.__cargomsSettings = null;
  return value;
}
