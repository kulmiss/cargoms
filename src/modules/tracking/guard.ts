import { createHmac, randomInt, createHash } from "crypto";

// Protection from guessing codes on the public tracking page.
// After 5 wrong codes in 15 minutes, the person must answer a small sum (captcha).

const WRONG_LIMIT = 5;
const WINDOW_MS = 15 * 60_000;
const wrong = new Map<string, { n: number; first: number }>();

function secret() {
  return (
    process.env.CAPTCHA_SECRET ||
    createHash("sha256")
      .update("cms-captcha:" + (process.env.DATABASE_URL ?? ""))
      .digest("hex")
  );
}

export function needsCaptcha(ip: string) {
  const w = wrong.get(ip);
  if (!w) return false;
  if (Date.now() - w.first > WINDOW_MS) {
    wrong.delete(ip);
    return false;
  }
  return w.n >= WRONG_LIMIT;
}

export function addWrong(ip: string) {
  const w = wrong.get(ip);
  if (!w || Date.now() - w.first > WINDOW_MS) wrong.set(ip, { n: 1, first: Date.now() });
  else w.n++;
  if (wrong.size > 50_000) wrong.clear();
}

export function clearWrong(ip: string) {
  wrong.delete(ip);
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
const usedTokens = new Map<string, number>(); // token -> time it ends
// Wrong answers per visitor. The answer is a small number, so guessing must be stopped.
const wrongAnswers = new Map<string, { n: number; first: number }>();
const WRONG_ANSWER_LIMIT = 5;

export function tooManyWrongAnswers(ip: string) {
  const w = wrongAnswers.get(ip);
  if (!w) return false;
  if (Date.now() - w.first > WINDOW_MS) {
    wrongAnswers.delete(ip);
    return false;
  }
  return w.n >= WRONG_ANSWER_LIMIT;
}

function addWrongAnswer(ip: string) {
  const w = wrongAnswers.get(ip);
  if (!w || Date.now() - w.first > WINDOW_MS) wrongAnswers.set(ip, { n: 1, first: Date.now() });
  else w.n++;
  if (wrongAnswers.size > 50_000) wrongAnswers.clear();
}

export function checkCaptcha(token: string | null | undefined, answer: string | null | undefined, ip = "") {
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
    addWrongAnswer(ip);
    return false;
  }
  return true;
}
