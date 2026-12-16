// Protection for the login page.
//
// 1. Account lock: 5 wrong passwords lock the account for 15 minutes. Then it opens by itself.
//    A manager can unlock it at once, and a password reset also unlocks it.
// 2. Place limit: one internet address (IP) may type 10 wrong passwords in 15 minutes.
//    After that, this address must wait. So one attacker cannot lock many workers.
//    (Behind the HTTPS server, the address comes from X-Forwarded-For. If there is no
//    address, only the account lock is used.)

export const MAX_WRONG_PASSWORDS = 5;
export const LOCK_MINUTES = 15;
export const IP_LIMIT = 10;
const WINDOW_MS = LOCK_MINUTES * 60_000;

/** Minutes left on an account lock. 0 = not locked (or the lock is over). */
export function lockMinutesLeft(lockedAt: Date | null | undefined, now = Date.now()): number {
  if (!lockedAt) return 0;
  const left = lockedAt.getTime() + WINDOW_MS - now;
  return left > 0 ? Math.ceil(left / 60_000) : 0;
}

// Kept on globalThis so the login page and the code page share one count
// (each page can get its own copy of this file).
const g = globalThis as unknown as { __cargomsWrongByIp?: Map<string, { n: number; first: number }> };
const wrongByIp = (g.__cargomsWrongByIp ??= new Map());

export function ipBlocked(ip: string, now = Date.now()) {
  if (!ip) return false;
  const w = wrongByIp.get(ip);
  if (!w) return false;
  if (now - w.first > WINDOW_MS) {
    wrongByIp.delete(ip);
    return false;
  }
  return w.n >= IP_LIMIT;
}

export function addIpWrong(ip: string, now = Date.now()) {
  if (!ip) return;
  const w = wrongByIp.get(ip);
  if (!w || now - w.first > WINDOW_MS) wrongByIp.set(ip, { n: 1, first: now });
  else w.n++;
  if (wrongByIp.size > 50_000) wrongByIp.clear(); // keep memory small
}
