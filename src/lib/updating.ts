import { stat } from "fs/promises";
import { join } from "path";

// While the system is being updated, nobody may save: if the update fails, the old database comes back, and
// everything saved after the copy would be lost. update.sh makes the file "closed", and takes it away at the end.

let last = { at: 0, closed: false };

/** Is the system closed for an update? Looks at the file at most one time each second. */
export async function isClosed(dir = process.env.CONTROL_DIR, now = Date.now()): Promise<boolean> {
  if (!dir) return false;
  if (now - last.at < 1000 && now >= last.at) return last.closed;
  const closed = await stat(join(/*turbopackIgnore: true*/ dir, "out", "closed")).then(
    () => true,
    () => false,
  );
  last = { at: now, closed };
  return closed;
}
