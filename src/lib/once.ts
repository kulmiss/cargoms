import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { ApiError } from "./api-error";

// "Save" pressed again after the internet stopped: the page did not get the answer, but the server may have saved the
// form already. The page sends the same key with both presses, so the second one gets the first answer.

const WAIT_MS = 20_000; // how long the second press waits for the first one
const STUCK_MS = 2 * 60_000; // the server stopped in the middle of a save: after this time, the key is free again

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function once<T>(userId: string, formKey: string, body: string, work: () => Promise<T>): Promise<T> {
  if (!/^[\w-]{8,100}$/.test(formKey)) throw new ApiError(400, "Bad request.");
  const key = `${userId}:${formKey}`;
  const bodyHash = createHash("sha256").update(body).digest("hex");
  const end = Date.now() + WAIT_MS;
  for (;;) {
    await db.savedForm.deleteMany({
      where: { key, answer: { equals: Prisma.DbNull }, at: { lt: new Date(Date.now() - STUCK_MS) } },
    });
    const mine = await db.savedForm.createMany({ data: { key, bodyHash }, skipDuplicates: true });
    if (mine.count) break;
    const first = await db.savedForm.findUnique({ where: { key } });
    if (first?.answer != null) {
      if (first.bodyHash !== bodyHash)
        throw new ApiError(
          409,
          "This was already saved the first time you pressed the button. What you changed after that is not saved. Look for it in the list and change it there.",
        );
      return first.answer as T;
    }
    if (Date.now() > end)
      throw new ApiError(409, "This is still being saved. Please wait a moment, then look for it in the list.");
    await pause(250); // still running, or it just failed (then the row is gone, and we try to save)
  }
  let out: T;
  try {
    out = await work();
  } catch (e) {
    // Nothing was saved: the person can change the form and press Save again.
    await db.savedForm.deleteMany({ where: { key } });
    throw e;
  }
  const answer = JSON.parse(JSON.stringify(out ?? { ok: true })) as Prisma.InputJsonValue;
  // The form is saved now. A problem with this last step must not look like a failed save.
  await db.savedForm.update({ where: { key }, data: { answer } }).catch((e) => console.error("once", e));
  return out;
}

export const cleanOldForms = () => db.savedForm.deleteMany({ where: { at: { lt: new Date(Date.now() - 2 * 864e5) } } });
