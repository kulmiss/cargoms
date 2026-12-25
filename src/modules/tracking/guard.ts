import { createHmac, randomBytes, randomInt } from "crypto";
import { db } from "@/lib/db";

// Protection from guessing codes on the public tracking page.
// After 5 wrong codes in 15 minutes, the person must answer a small sum (captcha).
// After 5 wrong answers in 15 minutes, or 30 wrong codes in 1 hour (also with right answers), the person waits.
//
// The counts are kept in the database (table GuessCount). Before, they were kept only in the app's memory:
// a restart of the app set them back to 0, and each page of the app could get its own copy.

// Kept on globalThis, because each page can get its own copy of this file.
const g = globalThis as unknown as {
  __cargomsCaptchaKey?: string;
  __cargomsUsedCaptchas?: Map<string, number>;
  __cargomsTrackLines?: Map<string, Promise<void>>;
};

const WRONG_LIMIT = 5;
const WRONG_ANSWER_LIMIT = 5;
/** A robot can answer the small sums. This stops it anyway: at most 30 wrong codes per hour from one address. */
const HOUR_LIMIT = 30;
const WINDOW_MIN = 15;

/** Count one more for this key. The count starts again from 1 when its time window is over. Returns the new count. */
async function bump(key: string, minutes: number) {
  const [row] = await db.$queryRaw<{ n: number }[]>`
    INSERT INTO "GuessCount" ("key", "n", "first") VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "n" = CASE WHEN "GuessCount"."first" < now() - make_interval(mins => ${minutes}::int) THEN 1 ELSE "GuessCount"."n" + 1 END,
      "first" = CASE WHEN "GuessCount"."first" < now() - make_interval(mins => ${minutes}::int) THEN now() ELSE "GuessCount"."first" END
    RETURNING "n"`;
  return row?.n ?? 0;
}

/** The count for this key in its time window (0 when the window is over). */
async function count(key: string, minutes: number) {
  const row = await db.guessCount.findUnique({ where: { key } });
  if (!row || row.first.getTime() < Date.now() - minutes * 60_000) return 0;
  return row.n;
}

/**
 * One look-up at a time for each address. Before, many guesses sent at the same moment were all looked up before
 * the first wrong one was counted, so the limits did not stop them.
 */
export async function oneAtATime<T>(ip: string, work: () => Promise<T>): Promise<T> {
  const lines = (g.__cargomsTrackLines ??= new Map());
  const before = lines.get(ip) ?? Promise.resolve();
  const mine = before.then(work);
  const end = mine.then(
    () => {},
    () => {},
  );
  lines.set(ip, end);
  void end.then(() => lines.get(ip) === end && lines.delete(ip));
  return mine;
}

export async function needsCaptcha(ip: string) {
  return (await count(`track:${ip}`, WINDOW_MIN)) >= WRONG_LIMIT;
}

export async function addWrong(ip: string) {
  await Promise.all([bump(`track:${ip}`, WINDOW_MIN), bump(`trackhour:${ip}`, 60)]);
}

export async function clearWrong(ip: string) {
  await db.guessCount.deleteMany({ where: { key: `track:${ip}` } });
}

/** Must this address wait? (Too many wrong answers to the sum, or too many wrong codes in one hour.) */
export async function mustWait(ip: string) {
  const [answers, hour] = await Promise.all([count(`trackans:${ip}`, WINDOW_MIN), count(`trackhour:${ip}`, 60)]);
  return answers >= WRONG_ANSWER_LIMIT || hour >= HOUR_LIMIT;
}

// The key that signs the sums. CAPTCHA_SECRET if it is set, otherwise a new random key each time the app starts
// (a sum shown before a restart then needs a new answer, which is fine). Before, the key was made from the
// database address, which is the same on every computer that uses the normal setup, so anyone could make answers.
function secret() {
  return process.env.CAPTCHA_SECRET || (g.__cargomsCaptchaKey ??= randomBytes(32).toString("hex"));
}

/** A small sum. The answer is kept inside a signed token. */
export function newCaptcha() {
  const a = randomInt(2, 10),
    b = randomInt(2, 10);
  const exp = Date.now() + 10 * 60_000;
  const sig = createHmac("sha256", secret())
    .update(`${a + b}|${exp}`)
    .digest("hex")
    .slice(0, 32);
  return { question: `${a} + ${b}`, token: `${exp}.${sig}` };
}

// Each sum can be answered only once (right or wrong). Otherwise one right answer could be used again and again.
// (In memory is fine here: after a restart the signing key is new, so old sums do not work anyway.)
const usedTokens = (g.__cargomsUsedCaptchas ??= new Map<string, number>()); // token -> time it ends

export async function checkCaptcha(token: string | null | undefined, answer: string | null | undefined, ip = "") {
  if (!token || !answer) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  if (usedTokens.has(token)) return false;
  const now = Date.now();
  for (const [t, end] of usedTokens) if (end < now) usedTokens.delete(t);
  if (usedTokens.size > 50_000) usedTokens.clear();
  usedTokens.set(token, Number(exp));
  const good = createHmac("sha256", secret())
    .update(`${Number(answer.trim())}|${exp}`)
    .digest("hex")
    .slice(0, 32);
  if (good !== sig) {
    await bump(`trackans:${ip}`, WINDOW_MIN);
    return false;
  }
  return true;
}

/** Remove old counts (called by the health job). */
export async function cleanOldGuesses() {
  await db.guessCount.deleteMany({ where: { first: { lt: new Date(Date.now() - 864e5) } } });
}
