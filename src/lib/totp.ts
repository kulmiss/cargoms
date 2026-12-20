// Authenticator app codes (TOTP, standard RFC 6238): 6 digits, a new code every 30 seconds.
// Works with Google Authenticator, Microsoft Authenticator, Authy and others.
import { createHmac, randomBytes, timingSafeEqual } from "crypto";

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_PERIOD_MS = 30_000;

export function base32Encode(buf: Buffer) {
  let bits = 0,
    value = 0,
    out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ABC[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ABC[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string) {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0,
    value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | ABC.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new random secret (160 bits), written in base32 for the app. */
export const newTotpSecret = () => base32Encode(randomBytes(20));

function codeForStep(secret: string, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

export const totpCode = (secret: string, now = Date.now()) => codeForStep(secret, Math.floor(now / TOTP_PERIOD_MS));

/** The time step of a right code (now, or 30 seconds before/after, for phone clocks that are a bit off). null = wrong code. */
export function totpStepFor(secret: string, code: string, now = Date.now()): number | null {
  const c = String(code).replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const step = Math.floor(now / TOTP_PERIOD_MS);
  for (const s of [step, step - 1, step + 1]) {
    if (timingSafeEqual(Buffer.from(codeForStep(secret, s)), Buffer.from(c))) return s;
  }
  return null;
}

/** The link inside the QR code that the authenticator app scans. */
export function otpauthUrl(secret: string, account: string, issuer: string) {
  const i = encodeURIComponent(issuer);
  return `otpauth://totp/${i}:${encodeURIComponent(account)}?secret=${secret}&issuer=${i}&algorithm=SHA1&digits=6&period=30`;
}
