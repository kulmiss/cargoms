import { randomInt } from "crypto";
import { db } from "@/lib/db";
import { cleanPhone, normalizePhone } from "@/lib/phone";
import { hashToken } from "@/lib/auth";

/** Find a worker by the phone they typed (with or without country code). */
export async function findUserByPhone(input: string) {
  const p = cleanPhone(input);
  const tries = new Set<string>();
  if (p.startsWith("+")) tries.add(p);
  else if (p.startsWith("00")) tries.add("+" + p.slice(2));
  const countries = await db.country.findMany({ select: { phoneCode: true, phoneLength: true, phoneLengthMax: true } });
  for (const c of countries) {
    const n = normalizePhone(p, c);
    if (n) tries.add(n);
  }
  if (!p.startsWith("+")) tries.add("+" + p);
  return db.user.findFirst({ where: { phone: { in: [...tries] } }, include: { role: true } });
}

export function makeResetCode() {
  return String(randomInt(100000, 999999));
}

export function hashCode(code: string) {
  return hashToken("reset:" + code);
}
