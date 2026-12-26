import { db } from "@/lib/db";
import { lockSecret, openSecret } from "@/lib/secret-box";

// Where the Twilio keys come from.
// 1. Settings > Messages (Twilio), typed by the super admin. Saved in the database. The token is locked (encrypted).
// 2. If nothing is saved there, the .env file (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, ...), like before.
// The super admin can also turn all messages off here, without deleting the keys.
// These keys are NOT part of the normal settings list, so the owner never sees them.

// Every message about an item needs its own template. WhatsApp refuses plain text when the customer did not write first.
export const TEMPLATE_KINDS = ["SAVED_SENDER", "SAVED_RECEIVER", "READY", "PICKED_UP", "RETURN", "REMINDER"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

export const isTemplateKind = (kind: string): kind is TemplateKind => TEMPLATE_KINDS.some((k) => k === kind);

export type TwilioConfig = {
  on: boolean;
  source: "settings" | "env" | "none";
  accountSid: string;
  authToken: string;
  smsFrom: string;
  whatsappFrom: string;
  templates: Record<TemplateKind, string>;
  /** The saved token could not be opened (SETTINGS_KEY is missing or was changed). */
  tokenUnreadable: boolean;
};

/** What we keep in the database (Setting "twilio"). */
type Saved = {
  on?: boolean;
  accountSid?: string;
  authTokenLocked?: string;
  smsFrom?: string;
  whatsappFrom?: string;
  templates?: Partial<Record<TemplateKind, string>>;
};

const ROW_KEY = "twilio";
const store = globalThis as unknown as { __cargomsTwilio?: { at: number; value: TwilioConfig } | null };

function fromEnv(): Omit<TwilioConfig, "on" | "source" | "tokenUnreadable"> {
  const e = process.env;
  return {
    accountSid: e.TWILIO_ACCOUNT_SID ?? "",
    authToken: e.TWILIO_AUTH_TOKEN ?? "",
    smsFrom: e.TWILIO_SMS_FROM ?? "",
    whatsappFrom: e.TWILIO_WHATSAPP_FROM ?? "",
    templates: Object.fromEntries(TEMPLATE_KINDS.map((k) => [k, e[`TWILIO_CONTENT_${k}`] ?? ""])) as Record<
      TemplateKind,
      string
    >,
  };
}

async function readSaved(): Promise<Saved | null> {
  const row = await db.setting.findUnique({ where: { key: ROW_KEY } });
  return (row?.value as Saved | null) ?? null;
}

export async function getTwilioConfig(): Promise<TwilioConfig> {
  const cache = store.__cargomsTwilio;
  if (cache && Date.now() - cache.at < 5000) return cache.value;
  const saved = await readSaved();
  const on = saved?.on ?? true;
  let value: TwilioConfig;
  if (saved?.accountSid) {
    const token = saved.authTokenLocked ? openSecret(saved.authTokenLocked) : "";
    value = {
      on,
      source: "settings",
      accountSid: saved.accountSid,
      authToken: token ?? "",
      smsFrom: saved.smsFrom ?? "",
      whatsappFrom: saved.whatsappFrom ?? "",
      templates: Object.fromEntries(TEMPLATE_KINDS.map((k) => [k, saved.templates?.[k] ?? ""])) as Record<
        TemplateKind,
        string
      >,
      tokenUnreadable: !!saved.authTokenLocked && token === null,
    };
  } else {
    const env = fromEnv();
    value = { on, source: env.accountSid ? "env" : "none", ...env, tokenUnreadable: false };
  }
  store.__cargomsTwilio = { at: Date.now(), value };
  return value;
}

export function clearTwilioCache() {
  store.__cargomsTwilio = null;
}

export type TwilioInput = {
  on: boolean;
  accountSid: string;
  authToken: string;
  smsFrom: string;
  whatsappFrom: string;
  templates: Record<TemplateKind, string>;
};

/** Save the keys typed in Settings. Empty Account SID = use the .env file again. */
export async function saveTwilioConfig(input: TwilioInput) {
  const value: Saved = input.accountSid
    ? {
        on: input.on,
        accountSid: input.accountSid,
        authTokenLocked: lockSecret(input.authToken),
        smsFrom: input.smsFrom,
        whatsappFrom: input.whatsappFrom,
        templates: input.templates,
      }
    : { on: input.on };
  await db.setting.upsert({ where: { key: ROW_KEY }, create: { key: ROW_KEY, value }, update: { value } });
  clearTwilioCache();
}
