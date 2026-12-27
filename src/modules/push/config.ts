import { z } from "zod";
import { db } from "@/lib/db";
import { lockSecret, openSecret } from "@/lib/secret-box";

// The Firebase key: with it, the server may send alerts to the phones of the drivers.
// The super admin puts it in Settings > Driver phone alerts. It is locked (encrypted) in the database
// and is NOT part of the normal settings list, so nobody else sees it.

/** The parts we use of the key file from Firebase (Project settings > Service accounts). */
export const FirebaseKey = z.object({
  type: z.literal("service_account"),
  project_id: z.string().regex(/^[a-z0-9-]{4,40}$/),
  client_email: z.email(),
  private_key: z.string().includes("BEGIN PRIVATE KEY"),
});
export type FirebaseKey = z.infer<typeof FirebaseKey>;

const ROW_KEY = "firebase";

/** key null + saved true = the saved key cannot be opened (SETTINGS_KEY was changed). */
export async function getFirebase(): Promise<{ saved: boolean; key: FirebaseKey | null }> {
  const row = await db.setting.findUnique({ where: { key: ROW_KEY } });
  const locked = (row?.value as { keyLocked?: string } | null)?.keyLocked;
  if (!locked) return { saved: false, key: null };
  const text = openSecret(locked);
  return { saved: true, key: text ? FirebaseKey.parse(JSON.parse(text)) : null };
}

export async function saveFirebase(key: FirebaseKey) {
  const value = { keyLocked: lockSecret(JSON.stringify(key)) };
  await db.setting.upsert({ where: { key: ROW_KEY }, create: { key: ROW_KEY, value }, update: { value } });
}

export const removeFirebase = () => db.setting.deleteMany({ where: { key: ROW_KEY } });
