import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { LOGIN_LIMITS_RANGE as R } from "@/lib/login-guard";
import { isOurFile } from "@/lib/storage";
import { getSettings, saveSetting, DEFAULT_SETTINGS, type SettingKey } from "@/lib/settings";
import { telegramReady } from "@/modules/outside-alerts/telegram";
import { backupStatus } from "@/lib/backup";
import { emailReady } from "@/modules/email/config";
import { emailAddress } from "@/modules/email/rules";
import { emailAccountant } from "@/modules/email/alerts";
import { waitingDays } from "@/modules/reminders";
import { logActivity } from "@/lib/activity";
import { LOYALTY_COLOR_KEYS, LOYALTY_LIMITS as LL, loyaltyProblem, sortLevels, type LoyaltyColor } from "@/lib/loyalty";
import { settingName } from "@/lib/activity-names";
import { DECORATION_KEYS, decorationToday, isDay } from "@/lib/decorations";

export const GET = route({ perm: "settings.manage" }, async () => ({
  settings: await getSettings(),
  defaults: DEFAULT_SETTINGS,
  /** For the pick up reminder: how many days each item waits that got no reminder yet. */
  waitingDays: await waitingDays(),
  telegramReady: await telegramReady(),
  emailReady: await emailReady(),
  // The backup files have a password. null = no backup box here.
  backupLocked: await backupStatus().then((b) => (b.state === "unknown" ? null : b.locked)),
}));

// The logo and the login picture must be files uploaded to our own system (the "branding" folder).
// Before, any link was saved: a link to another website was then loaded on the login page, the customer
// pages and every receipt, so that website could see every visitor.
const brandPicture = (what: string) =>
  z
    .string()
    .max(500)
    .refine(
      (u) => u === "" || ((u.startsWith("/api/v1/files/branding/") || !u.startsWith("/")) && isOurFile(u)),
      `${what}: please upload the picture here. A link to another website is not allowed.`,
    );
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must look like #2563eb.");
// A message is sent as SMS. A long text costs many SMS, so we keep it short.
const msgText = z
  .string()
  .trim()
  .min(5, "A message must have at least 5 letters.")
  .max(500, "A message can have 500 letters at most.");

const Schema = z.object({
  branding: z
    .object({
      name: z.string().trim().min(1, "Please type the company name. It can not be empty.").max(40),
      slogan: z.string().max(80),
      logoUrl: brandPicture("Logo"),
      loginImageUrl: brandPicture("Login picture"),
      brandColor: color,
    })
    .optional(),
  messageTexts: z
    .object({
      savedSender: msgText,
      savedReceiver: msgText,
      ready: msgText,
      pickedUp: msgText,
      returned: msgText.optional(),
      reminder: msgText.optional(),
      resetCode: msgText.includes("{code}", { message: "The reset message must have {code} in it." }),
    })
    .optional(),
  forbiddenItems: z
    .array(z.string().trim().min(1).max(60, "Each item that is not allowed: 60 letters max."))
    .max(100, "You can have 100 items that are not allowed, not more.")
    .optional(),
  // Every number has an easy message. Before, an empty or wrong box showed words like
  // 'Too small: expected number to be >0' or 'Please check "notPickedUpDays"'.
  maxWeightKg: z
    .number({ error: "Max weight: please type a number, like 50." })
    .positive("Max weight must be more than 0 kg.")
    .max(10000, "Max weight: 10000 kg or less.")
    .optional(),
  notPickedUpDays: z
    .number({ error: "Days before 'not picked up': please type a number, like 14." })
    .int("Days before 'not picked up': please type a whole number.")
    .min(1, "Days before 'not picked up': 1 or more.")
    .max(365, "Days before 'not picked up': 365 or less.")
    .optional(),
  reminderDays: z
    .number({ error: "Reminder: please type a number of days. Type 0 for no reminder." })
    .int("Reminder: please type a whole number of days.")
    .min(0, "Reminder: 0 or more days. Type 0 for no reminder.")
    .max(60, "Reminder: 60 days or less.")
    .optional(),
  dailySummary: z
    .object({
      on: z.boolean(),
      hour: z
        .number({ error: "Daily summary: please pick the hour." })
        .int("Daily summary: please pick a whole hour.")
        .min(0, "Daily summary: the hour is from 0 to 23.")
        .max(23, "Daily summary: the hour is from 0 to 23."),
    })
    .optional(),
  backupOnTelegram: z.object({ message: z.boolean(), file: z.boolean() }).optional(),
  watchOnTelegram: z.boolean().optional(),
  accountantEmail: emailAddress.optional(),
  idleLogoutMinutes: z
    .number({ error: "Auto logout: please type a number of minutes. Type 0 for never." })
    .int("Auto logout: please type a whole number of minutes.")
    .min(0, "Auto logout: 0 or more minutes. Type 0 for never.")
    .max(24 * 60, "Auto logout: 1440 minutes (1 day) or less.")
    .optional(),
  calendar: z.enum(["gregorian", "ethiopian"]).optional(),
  lateFactor: z
    .number({ error: "Late item alert: please type a number, like 1.5." })
    .min(1, "Late item alert: 1 or more.")
    .max(10, "Late item alert: 10 or less.")
    .optional(),
  messageCost: z
    .record(z.string(), z.number({ error: "Message price: please type a number." }).min(0, "Message price: 0 or more."))
    .optional(),
  loginLimits: z
    .object({
      wrongPasswords: z
        .number()
        .int("Please type a whole number.")
        .min(R.wrongPasswords.min, `Wrong passwords: ${R.wrongPasswords.min} or more.`)
        .max(R.wrongPasswords.max, `Wrong passwords: ${R.wrongPasswords.max} or less.`),
      lockMinutes: z
        .number()
        .int("Please type a whole number.")
        .min(R.lockMinutes.min, `Wait time: ${R.lockMinutes.min} minutes or more.`)
        .max(R.lockMinutes.max, `Wait time: ${R.lockMinutes.max} minutes (1 day) or less.`),
    })
    .optional(),
  loyalty: z
    .object({
      on: z.boolean(),
      every: z
        .number()
        .int("Please type a whole number.")
        .min(LL.minEvery, `"Every how many shipments": ${LL.minEvery} or more.`)
        .max(LL.maxEvery, `"Every how many shipments": ${LL.maxEvery} or less.`),
      levels: z
        .array(
          z.object({
            name: z.string().trim().min(1, "Each level needs a name.").max(20, "Level name: 20 letters max."),
            from: z
              .number()
              .int("Please type a whole number.")
              .min(1, '"From shipment" must be 1 or more.')
              .max(LL.maxFrom),
            percent: z
              .number()
              .int("The discount must be a whole number, like 10.")
              .min(1, "The discount must be 1% or more.")
              .max(LL.maxPercent, `The discount can be ${LL.maxPercent}% at most.`),
            color: z.enum(LOYALTY_COLOR_KEYS as [LoyaltyColor, ...LoyaltyColor[]], {
              message: "Please pick a badge color.",
            }),
          }),
        )
        .max(LL.maxLevels, `You can have ${LL.maxLevels} levels, not more.`),
    })
    .transform((l) => ({ ...l, levels: sortLevels(l.levels) }))
    .superRefine((l, ctx) => {
      const p = loyaltyProblem(l);
      if (p) ctx.addIssue({ code: "custom", message: p });
    })
    .optional(),
  decoration: z
    .object({
      on: z.boolean(),
      event: z.enum(DECORATION_KEYS, { message: "Please pick an event from the list." }),
      until: z.string().refine((d) => d === "" || isDay(d), "Last day: please pick a day, or leave it empty."),
    })
    .refine((d) => !d.on || !d.until || d.until >= decorationToday(), {
      message: "The last day is already over. Please pick today or a later day.",
    })
    .optional(),
});

// Settings only the super admin can change, and what the others read when they try.
const SUPER_ADMIN_ONLY: Partial<Record<SettingKey, string>> = {
  loginLimits: "Only the super admin can change the login safety numbers.",
  decoration: "Only the super admin can change the decorations.",
};

export const PATCH = route({ perm: "settings.manage" }, async ({ req, user }) => {
  const data = await body(req, Schema);
  const before = await getSettings();
  // A page that was open since before an update does not know every message. Those texts stay as they are.
  if (data.messageTexts) data.messageTexts = { ...before.messageTexts, ...data.messageTexts };
  for (const [k, message] of Object.entries(SUPER_ADMIN_ONLY))
    if (
      data[k as keyof typeof data] !== undefined &&
      !isDeepStrictEqual(data[k as keyof typeof data], before[k as SettingKey]) &&
      !user.isSuperAdmin
    )
      fail(403, message);
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    const key = k as SettingKey;
    // The database does not keep the order of the words in a setting, so the texts cannot be compared.
    if (isDeepStrictEqual(before[key], v)) continue;
    await saveSetting(key, v as never);
    await logActivity({
      user,
      action: "settings.update",
      entity: "setting",
      entityId: key,
      summary: `Changed setting: ${settingName(key)}`,
      before: before[key],
      after: v,
      branchId: null,
    });
    if (key === "accountantEmail" && v) emailAccountant(v as string);
  }
  return { settings: await getSettings() };
});
