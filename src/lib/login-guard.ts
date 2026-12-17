// Protection for the login page.
//
// 1. Account lock: 5 wrong passwords lock the account for 15 minutes. Then it opens by itself.
//    A manager can unlock it at once, and a password reset also unlocks it.
// 2. Place limit (owner's wish, 17 Dec 2026: never block a whole branch):
//    one internet address (IP) that types wrong passwords for MORE than 10 DIFFERENT phone numbers
//    in 15 minutes is guessing. Then NEW people at that address wait 15 minutes.
//    Workers who logged in from that address in the last 30 days still get in (see knownPlace).
//    Many wrong passwords for the same few workers never block the place: the account lock handles them.
//    (Behind the HTTPS server, the address comes from X-Forwarded-For. If there is no
//    address, only the account lock is used.)

export const MAX_WRONG_PASSWORDS = 5;
export const LOCK_MINUTES = 15;
/** More than this many different phone numbers with a wrong password from one place = guessing. */
export const IP_PHONE_LIMIT = 10;
export const KNOWN_PLACE_DAYS = 30;
const WINDOW_MS = LOCK_MINUTES * 60_000;

/** Minutes left on an account lock. 0 = not locked (or the lock is over). */
export function lockMinutesLeft(lockedAt: Date | null | undefined, now = Date.now()): number {
  if (!lockedAt) return 0;
  const left = lockedAt.getTime() + WINDOW_MS - now;
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}

// Kept on globalThis so the login page and the code page share one count
// (each page can get its own copy of this file).
const g = globalThis as unknown as { __cargomsWrongPhonesByIp?: Map<string, { phones: Set<string>; first: number }> };
const wrongByIp = (g.__cargomsWrongPhonesByIp ??= new Map());

/** Is this place guessing (wrong passwords for more than 10 different phones in 15 minutes)? */
export function ipBlocked(ip: string, now = Date.now()) {
  if (!ip) return false;
  const w = wrongByIp.get(ip);
  if (!w) return false;
  if (now - w.first > WINDOW_MS) {
    wrongByIp.delete(ip);
    return false;
  }
  return w.phones.size > IP_PHONE_LIMIT;
}

/** Count a wrong password (or code) from this place, for this phone number. */
export function addIpWrong(ip: string, phone: string, now = Date.now()) {
  if (!ip) return;
  const key = phone.replace(/\D/g, "").slice(-9) || phone; // the same phone typed with or without +251 / 0
  const w = wrongByIp.get(ip);
  if (!w || now - w.first > WINDOW_MS) wrongByIp.set(ip, { phones: new Set([key]), first: now });
  else if (w.phones.size <= IP_PHONE_LIMIT * 4) w.phones.add(key); // enough to know; keep memory small
  if (wrongByIp.size > 50_000) wrongByIp.clear(); // keep memory small
}
