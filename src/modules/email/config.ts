import { db } from "@/lib/db";
import { lockSecret, openSecret } from "@/lib/secret-box";
import type { ProviderKey } from "./providers";

// The email account that sends reports and alerts. The super admin types it in Settings > Email.
// The password is saved locked (encrypted). It is NOT part of the normal settings list, so the owner never sees it.

export type EmailConfig = {
  /** Something is saved. */
  saved: boolean;
  /** The switch in Settings > Email. */
  on: boolean;
  provider: ProviderKey;
  host: string;
  port: number;
  user: string;
  password: string;
  /** The address the emails come from, the name next to it (empty = the company name), and where answers go. */
  from: string;
  fromName: string;
  replyTo: string;
  /** The saved password could not be opened (SETTINGS_KEY is missing or was changed). */
  passwordUnreadable: boolean;
};

export type EmailInput = Omit<EmailConfig, "saved" | "passwordUnreadable">;
type Saved = Omit<EmailInput, "password"> & { passwordLocked: string };

const ROW_KEY = "email";
const NOTHING: EmailConfig = {
  saved: false,
  on: false,
  provider: "gmail",
  host: "",
  port: 465,
  user: "",
  password: "",
  from: "",
  fromName: "",
  replyTo: "",
  passwordUnreadable: false,
};
const store = globalThis as unknown as { __cargomsEmail?: { at: number; value: EmailConfig } | null };

/**
 * Never throws. When the database does not answer, the last known values are used, whatever their age:
 * "The database is not answering" is the alert that matters most, and it must still go out.
 */
export async function getEmailConfig(): Promise<EmailConfig> {
  const cache = store.__cargomsEmail;
  if (cache && Date.now() - cache.at < 5000) return cache.value;
  let saved: Saved | null;
  try {
    saved = ((await db.setting.findUnique({ where: { key: ROW_KEY } }))?.value as Saved | undefined) ?? null;
  } catch {
    return cache?.value ?? NOTHING;
  }
  let value = NOTHING;
  if (saved) {
    const { passwordLocked, ...rest } = saved;
    const password = openSecret(passwordLocked);
    value = { ...rest, saved: true, password: password ?? "", passwordUnreadable: password === null };
  }
  store.__cargomsEmail = { at: Date.now(), value };
  return value;
}

/** Can emails go out now? */
export async function emailReady() {
  const c = await getEmailConfig();
  return c.on && !!c.host && !!c.password;
}

export async function saveEmailConfig({ password, ...rest }: EmailInput) {
  const value: Saved = { ...rest, passwordLocked: lockSecret(password) };
  await db.setting.upsert({ where: { key: ROW_KEY }, create: { key: ROW_KEY, value }, update: { value } });
  store.__cargomsEmail = null;
  await getEmailConfig();
}

export async function removeEmailConfig() {
  await db.setting.deleteMany({ where: { key: ROW_KEY } });
  store.__cargomsEmail = null;
  await getEmailConfig();
}
