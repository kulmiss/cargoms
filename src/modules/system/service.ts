import { randomBytes } from "crypto";
import { stat, writeFile } from "fs/promises";
import { join } from "path";
import { logActivity } from "@/lib/activity";
import { fail } from "@/lib/api";
import type { CurrentUser } from "@/lib/auth";
import { writeExcelLists } from "./excel";
import { askHelper, askWholeBackup, controlDir, isAlive, parseFields, readText, wholeDir, type Fields } from "./files";

// The page "Update and backup". Only for the super admin (every address has perm: ONLY_SUPER_ADMIN).
// This file only asks and reads. The work is done by update.sh and docker/whole-backup.sh.

const HELPER_FRESH = 45; // seconds. The helper says "I am here" every 10 seconds
const NOT_TAKEN = 60_000; // the note was not picked up after this time: say so

type Asked = { id: string; at: number };
type Ticket = { userId: string; sessionId: string; file: string; until: number };
// On globalThis: Next.js can load this file more than one time.
const g = globalThis as unknown as {
  __sysUpdate?: Asked;
  __sysCheck?: Asked;
  __sysBackup?: Asked & { preparing: boolean; error?: string };
  __sysTickets?: Map<string, Ticket>;
};
const tickets = () => (g.__sysTickets ??= new Map());

/** The demo website shares its login with everybody. It must never update the server or give out data. */
export function notOnDemo() {
  if (process.env.DEMO_MODE === "true") fail(403, "This does not work on the demo website.");
}

export type WorkState = "idle" | "working" | "done" | "failed" | "stuck";
const STATES: WorkState[] = ["idle", "working", "done", "failed", "stuck"];

/** The answer of the helper or the backup box. A request that nobody took yet also counts as "working". */
function work(f: Fields, asked: Asked | undefined, late: string) {
  // Another answer that is newer than our press also counts (somebody ran update.sh by hand after it).
  const mine = asked && f.id !== asked.id && !(Date.parse(f.at ?? "") > asked.at);
  if (mine)
    return Date.now() - asked.at < NOT_TAKEN
      ? { state: "working" as const, step: "wait", message: "Starting...", startedAt: null, at: null }
      : { state: "failed" as const, step: "wait", message: late, startedAt: null, at: null };
  return {
    state: STATES.find((s) => s === f.state) ?? ("idle" as const),
    step: f.step ?? "",
    message: f.message ?? "",
    startedAt: f.startedAt || null,
    at: f.at || null,
  };
}

const lines = (text: string, max: number) =>
  text
    .split("\n")
    .filter(Boolean)
    .slice(0, max)
    .map((l) => l.split("\t"));

async function updatePart() {
  const dir = controlDir();
  const [helper, status, version, news, history] = await Promise.all([
    isAlive(dir, HELPER_FRESH),
    dir ? readText(dir, "out", "status") : "",
    dir ? readText(dir, "out", "version") : "",
    dir ? readText(dir, "out", "news") : "",
    dir ? readText(dir, "out", "history") : "",
  ]);
  const v = parseFields(version);
  const checkedAt = v.checkedAt || null;
  const asked = g.__sysCheck;
  return {
    /** The helper (update-helper.sh) runs on the server. Without it the button can not work. */
    helper,
    work: work(parseFields(status), g.__sysUpdate, "The update helper did not answer. Please try again."),
    checking:
      !!asked && Date.now() - asked.at < 3 * NOT_TAKEN && (!checkedAt || Date.parse(checkedAt) < asked.at - 1000),
    current: v.current || null,
    currentDate: v.currentDate || null,
    newest: v.newest || null,
    newestDate: v.newestDate || null,
    checkedAt,
    problem: v.problem || null,
    news: lines(news, 30).map(([id, date, text]) => ({ id, date, text: text ?? "" })),
    history: lines(history, 10).map(([at, result, from, to]) => ({ at, result, from, to })),
  };
}

/** The version that waits to be installed (for the email to the super admin). null = nothing new. */
export async function newVersion() {
  const { newest, current, news } = await updatePart();
  if (!newest || !current || newest === current) return null;
  return {
    id: newest,
    news: news
      .map((n) => n.text)
      .filter(Boolean)
      .slice(0, 10),
  };
}

const FILE = /^full-backup_[\d_-]+\.zip$/;

async function backupPart() {
  const dir = wholeDir();
  const f = parseFields(dir ? await readText(dir, "out", "status") : "");
  const job = g.__sysBackup;
  const w = job?.preparing
    ? { state: "working" as const, step: "excel", message: "Writing the Excel lists...", startedAt: null, at: null }
    : job?.error
      ? { state: "failed" as const, step: "excel", message: job.error, startedAt: null, at: null }
      : work(f, job, "The backup box did not answer. Please try again.");
  const name = w.state === "done" && f.file && FILE.test(f.file) ? f.file : null;
  const info = name ? await stat(join(/*turbopackIgnore: true*/ dir!, "out", name)).catch(() => null) : null;
  return {
    /** The backup box answers. It is only there with Docker. */
    works: w.state === "working" || (await isAlive(dir, 60)), // it says nothing while it makes a big file
    work: w,
    file: name && info ? { name, bytes: info.size, photos: f.photos === "yes", madeAt: info.mtime } : null,
    photosInCloud: process.env.STORAGE === "s3",
  };
}

export async function overview() {
  if (process.env.DEMO_MODE === "true") return { demo: true as const };
  const [update, backup] = await Promise.all([updatePart(), backupPart()]);
  return { demo: false as const, update, backup };
}

async function failIfBusy() {
  const [u, b] = await Promise.all([updatePart(), backupPart()]);
  if (u.work.state === "working") fail(409, "An update is running now. Please wait until it is done.");
  if (b.work.state === "working") fail(409, "A backup file is being made now. Please wait until it is ready.");
  return u;
}

const NO_HELPER = "The update helper does not run on the server. Look at the steps on this page.";

export async function check() {
  notOnDemo();
  if (!(await updatePart()).helper) fail(400, NO_HELPER);
  const at = Date.now();
  g.__sysCheck = { id: await askHelper("check"), at };
}

export async function startUpdate(user: CurrentUser, version: string) {
  const u = await failIfBusy();
  if (!u.helper) fail(400, NO_HELPER);
  if (u.work.state === "stuck") fail(409, "The last update needs help from your IT person first.");
  if (!u.newest || u.newest === u.current) fail(400, "You have the newest version already.");
  // The super admin said yes to the version on the screen, not to one that came a second ago.
  if (u.newest !== version) fail(409, "There is a newer version now. Please look at the list again.");
  await logActivity({
    user,
    action: "system.update",
    entity: "system",
    summary: `Started an update to version ${version.slice(0, 7)}`,
    branchId: null,
  });
  g.__sysUpdate = { id: await askHelper("update", version), at: Date.now() };
}

export async function makeBackup(user: CurrentUser, password: string, photos: boolean) {
  if (!(await isAlive(wholeDir(), 30))) fail(400, "The backup box does not run. It works only with Docker.");
  await failIfBusy();
  if (g.__sysBackup?.preparing) fail(409, "A backup file is being made now. Please wait until it is ready.");
  const job = (g.__sysBackup = { id: "", at: Date.now(), preparing: true, error: undefined as string | undefined });
  tickets().clear(); // the old file goes away
  await logActivity({
    user,
    action: "system.backup",
    entity: "system",
    summary: `Asked for a full backup file (${photos ? "with" : "without"} photos)`,
    branchId: null,
  });
  // In the background: the lists of a big company take longer than a browser waits.
  void askWholeBackup(password, photos, (dir) => writeExcelLists(dir, user.timeZone))
    .then((id) => Object.assign(job, { id, at: Date.now(), preparing: false }))
    .catch((e) => {
      console.error("Backup file failed", e);
      Object.assign(job, { preparing: false, error: "The Excel lists could not be written. Is the disk full?" });
    });
}

export async function deleteBackup(user: CurrentUser) {
  notOnDemo();
  const dir = wholeDir();
  const { file, work: w } = await backupPart();
  if (w.state === "working") fail(409, "A backup file is being made now. Please wait until it is ready.");
  if (!dir || !file) return fail(404, "There is no backup file.");
  tickets().clear();
  g.__sysBackup = undefined;
  await writeFile(join(/*turbopackIgnore: true*/ dir, "ask", "delete"), "");
  await logActivity({
    user,
    action: "system.backup_delete",
    entity: "system",
    summary: `Deleted the backup file ${file.name}`,
    branchId: null,
  });
}

/** After the password: an address for the download. It works 6 hours, only in this login (slow internet can go on). */
export async function openBackup(user: CurrentUser) {
  const { file } = await backupPart();
  if (!file) return fail(404, "There is no backup file. Please make a new one.");
  const all = tickets();
  for (const [k, t] of all) if (t.until < Date.now()) all.delete(k);
  const ticket = randomBytes(24).toString("hex");
  all.set(ticket, { userId: user.id, sessionId: user.sessionId, file: file.name, until: Date.now() + 6 * 3600_000 });
  await logActivity({
    user,
    action: "system.backup_open",
    entity: "system",
    summary: `Downloaded the backup file ${file.name}`,
    branchId: null,
  });
  return { url: `/api/v1/system/backup/file?ticket=${ticket}` };
}

export async function fileForTicket(user: CurrentUser, ticket: string) {
  const t = tickets().get(ticket);
  if (!t || t.until < Date.now() || t.userId !== user.id || t.sessionId !== user.sessionId)
    return fail(403, "This download has ended. Please press Download again.");
  const path = join(/*turbopackIgnore: true*/ wholeDir()!, "out", t.file);
  const info = await stat(path).catch(() => null);
  if (!info) return fail(404, "The backup file is not there any more. Please make a new one.");
  return { path, name: t.file, bytes: info.size };
}
