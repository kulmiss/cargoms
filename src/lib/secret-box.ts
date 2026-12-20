import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

// Locks (encrypts) a secret before we save it in the database, and opens it again.
// The key comes from SETTINGS_KEY in the .env file. Without the key, nobody can read
// the secret, even with a copy of the database. Method: AES-256-GCM (a strong, normal lock).
// If SETTINGS_KEY changes, old saved secrets cannot be opened: type them again in Settings.

const PREFIX = "v1:";

function key() {
  const k = process.env.SETTINGS_KEY ?? "";
  if (k.length < 16) return null;
  return createHash("sha256").update(k).digest();
}

/** True when SETTINGS_KEY is set (16 letters or more), so we can lock secrets. */
export function canLockSecrets() {
  return key() !== null;
}

export function lockSecret(plain: string): string {
  const k = key();
  if (!k) throw new Error("SETTINGS_KEY is missing.");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return PREFIX + [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

/** Opens a locked secret. Gives null if the key is missing or wrong. */
export function openSecret(locked: string): string | null {
  const k = key();
  if (!k || !locked.startsWith(PREFIX)) return null;
  try {
    const [iv, tag, data] = locked
      .slice(PREFIX.length)
      .split(".")
      .map((s) => Buffer.from(s, "base64"));
    const d = createDecipheriv("aes-256-gcm", k, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
