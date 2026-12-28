import { mkdir, readFile, rename, rm, writeFile } from "fs/promises";
import { randomUUID } from "crypto";
import { join } from "path";

// The app has no power over the server. It only leaves small notes in folders, and reads the answers:
//  - CONTROL_DIR: the update helper (update-helper.sh, outside Docker) makes the updates
//  - WHOLE_BACKUP_DIR: the backup box (docker/whole-backup.sh) makes the zip file

export const controlDir = () => process.env.CONTROL_DIR || null;
export const wholeDir = () => process.env.WHOLE_BACKUP_DIR || null;

export type Fields = Record<string, string>;

/** Reads "name=value" lines. */
export function parseFields(text: string): Fields {
  const out: Fields = {};
  for (const line of text.split("\n")) {
    const i = line.indexOf("=");
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 1).trim();
  }
  return out;
}

export const readText = (...path: string[]) =>
  readFile(join(/*turbopackIgnore: true*/ ...path), "utf8").catch(() => "");

/** Is the program behind this folder working? It writes the time (seconds) into "alive" again and again. */
export async function isAlive(dir: string | null, maxSeconds: number, now = Date.now()) {
  if (!dir) return false;
  const at = Number(await readText(dir, "out", "alive"));
  return at > 0 && Math.abs(now / 1000 - at) < maxSeconds;
}

/** A note for the update helper. Written to a side file first, so the helper never reads half a note. */
export async function askHelper(action: "check" | "update", version?: string) {
  const dir = join(/*turbopackIgnore: true*/ controlDir()!, "in");
  const id = randomUUID();
  const part = join(dir, `${id}.part`);
  await writeFile(part, `id=${id}\naction=${action}\n${version ? `version=${version}\n` : ""}`);
  await rename(part, join(dir, "request"));
  return id;
}

/** Asks the backup box for a zip file. "fill" writes the Excel files. The file "id" comes last: then the box starts. */
export async function askWholeBackup(password: string, photos: boolean, fill: (excelDir: string) => Promise<void>) {
  const ask = join(/*turbopackIgnore: true*/ wholeDir()!, "ask");
  const id = randomUUID();
  const dir = join(ask, "request");
  await rm(dir, { recursive: true, force: true });
  try {
    await mkdir(join(dir, "excel"), { recursive: true, mode: 0o700 });
    await fill(join(dir, "excel"));
    await writeFile(join(dir, "password"), password, { mode: 0o600 });
    if (photos) await writeFile(join(dir, "photos"), "");
    await writeFile(join(dir, "id.part"), id);
    await rename(join(dir, "id.part"), join(dir, "id"));
  } catch (e) {
    await rm(dir, { recursive: true, force: true });
    throw e;
  }
  return id;
}
