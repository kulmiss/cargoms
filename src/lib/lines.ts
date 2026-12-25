/**
 * Does the work for each thing of a list, a few at the same time ("lines", like at a counter).
 * Starts no new ones after "seconds": the next run of the job goes on. Gives how many were started.
 * One that fails does not stop the others.
 */
export async function inLines<T>(
  list: T[],
  work: (x: T) => Promise<unknown>,
  { lines = 5, seconds = 40 }: { lines?: number; seconds?: number } = {},
) {
  const stopAt = Date.now() + seconds * 1000;
  let started = 0;
  const line = async () => {
    while (started < list.length && Date.now() < stopAt) {
      const x = list[started++];
      try {
        await work(x);
      } catch (e) {
        console.error("one of a list failed", e);
      }
    }
  };
  await Promise.all(Array.from({ length: lines }, line));
  return started;
}

/** Lets the app answer other people in the middle of a long job. Call it every few rows. */
export const breathe = () => new Promise<void>((r) => setImmediate(r));
