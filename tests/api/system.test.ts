// The page "Update and backup". On the test app these tests play the update helper and the backup box: they write the
// answers into the same folders. On the staging copy the real backup box works, so there it makes a real zip file.
// (The real update with Docker is tested in scripts/staging/update-test.sh.)
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import ExcelJS from "exceljs";
import { BASE, call, login, PASSWORD, PHONES, sleep } from "./helpers";
import { testDb } from "./db";

const TMP = process.env.TMPDIR ?? tmpdir();
const CONTROL = process.env.TEST_CONTROL_DIR ?? join(TMP, "cargoms-test-control");
const WHOLE = join(TMP, "cargoms-test-whole-backup");
const REAL_BOX = !!process.env.TEST_REAL_BACKUP_BOX;
const OUT = join(CONTROL, "out");
const ZIP_PASSWORD = "a long zip password 1";
const OLD = "a".repeat(40);
const NEW = "b".repeat(40);

const answer = (name: string, text: string) => writeFileSync(join(OUT, name), text);
const alive = () => answer("alive", String(Math.floor(Date.now() / 1000)));
const version = (newest: string) =>
  answer(
    "version",
    `current=${OLD}\ncurrentDate=2026-12-28T10:00:00Z\nnewest=${newest}\nnewestDate=2026-12-28T12:00:00Z\ncheckedAt=${new Date().toISOString()}\nproblem=\n`,
  );
const note = () => {
  const f = join(CONTROL, "in", "request");
  return existsSync(f) ? readFileSync(f, "utf8") : "";
};
const page = async () => (await call(await login(PHONES.superAdmin), "GET", "/system")).data;
const clean = () => {
  for (const f of ["alive", "version", "status", "news", "history", "closed"]) rmSync(join(OUT, f), { force: true });
};

beforeAll(clean);
afterAll(async () => {
  clean();
  await testDb.user.updateMany({ where: { phone: PHONES.superAdmin }, data: { failedLogins: 0, lockedAt: null } });
});

describe("who may use it", () => {
  it("only the super admin, not the owner and not a manager", async () => {
    for (const phone of [PHONES.owner, PHONES.boleManager]) {
      const t = await login(phone);
      for (const [m, p] of [
        ["GET", "/system"],
        ["POST", "/system/check"],
        ["POST", "/system/update"],
        ["POST", "/system/backup"],
        ["DELETE", "/system/backup"],
        ["POST", "/system/backup/open"],
        ["GET", "/system/backup/file?ticket=x"],
      ])
        expect((await call(t, m, p, m === "POST" ? {} : undefined)).status, `${m} ${p}`).toBe(403);
    }
    expect((await call(null, "GET", "/system")).status).toBe(401);
  });
});

describe("the update button", () => {
  it("without the helper it says what to do, and asks for nothing", async () => {
    const sa = await login(PHONES.superAdmin);
    expect((await page()).update.helper).toBe(false);
    const r = await call(sa, "POST", "/system/update", { password: PASSWORD, version: NEW });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain("helper");
  });

  it("shows the new version and what is in it", async () => {
    alive();
    version(NEW);
    answer("news", `${NEW}\t2026-12-28T12:00:00Z\tNew button for the counter\n`);
    const { update } = await page();
    expect(update.helper).toBe(true);
    expect(update.newest).toBe(NEW);
    expect(update.news).toEqual([{ id: NEW, date: "2026-12-28T12:00:00Z", text: "New button for the counter" }]);
  });

  it("a wrong password or another version starts nothing", async () => {
    alive();
    const sa = await login(PHONES.superAdmin);
    const before = note();
    const wrong = await call(sa, "POST", "/system/update", { password: "not-it", version: NEW });
    expect(wrong.status).toBe(400);
    expect(wrong.data.field).toBe("password");
    expect((await call(sa, "POST", "/system/update", { password: PASSWORD, version: "c".repeat(40) })).status).toBe(
      409,
    );
    expect((await call(sa, "POST", "/system/update", { password: PASSWORD, version: "main; rm x" })).status).toBe(400);
    expect(note()).toBe(before);
  });

  it("the right password leaves one note for the helper, and a second press is refused", async () => {
    alive();
    const sa = await login(PHONES.superAdmin);
    expect((await call(sa, "POST", "/system/update", { password: PASSWORD, version: NEW })).status).toBe(200);
    expect(note()).toMatch(new RegExp(`^id=[0-9a-f-]{36}\naction=update\nversion=${NEW}\n$`));
    expect((await page()).update.work.state).toBe("working");
    expect((await call(sa, "POST", "/system/update", { password: PASSWORD, version: NEW })).status).toBe(409);
    const log = await testDb.activityLog.findFirst({ where: { action: "system.update" }, orderBy: { at: "desc" } });
    expect(log?.summary).toContain(NEW.slice(0, 7));
    // The helper is done.
    const id = /^id=(.*)$/m.exec(note())![1];
    answer("status", `id=${id}\nstate=done\nstep=test\nmessage=The update is done.\nfrom=${OLD}\nto=${NEW}\n`);
    expect((await page()).update.work).toMatchObject({ state: "done", message: "The update is done." });
  });
});

describe("while the system is closed for an update", () => {
  it("people can look, but nobody can save or log in, and no background work runs", async () => {
    const t = await login(PHONES.boleCounter);
    answer("closed", "now");
    try {
      await sleep(1100);
      const save = await fetch(`${BASE}/api/v1/shipments`, {
        method: "POST",
        headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
        body: "{}",
      });
      expect(save.status).toBe(503);
      expect(save.headers.get("x-updating")).toBe("1");
      expect((await save.json()).error).toContain("being updated");
      expect((await call(null, "POST", "/auth/login", { phone: PHONES.boleCounter, password: PASSWORD })).status).toBe(
        503,
      );
      const look = await fetch(`${BASE}/api/v1/alerts?count=1`, { headers: { authorization: `Bearer ${t}` } });
      expect(look.status).toBe(200);
      expect(look.headers.get("x-updating")).toBe("1");
      expect((await call(null, "GET", "/api/health")).data).toMatchObject({ ok: true, updating: true });
      const jobs = await fetch(`${BASE}/api/v1/cron?force=1`, { headers: { authorization: "Bearer test-cron" } });
      expect((await jobs.json()).skipped).toContain("updated");
    } finally {
      rmSync(join(OUT, "closed"), { force: true });
      await sleep(1100);
    }
    expect((await call(null, "GET", "/api/health")).data.updating).toBeUndefined();
  });
});

describe("the backup file", () => {
  const ASK = join(WHOLE, "ask");
  const box = (text: string) => writeFileSync(join(WHOLE, "out", "status"), text);
  const wait = async (ok: (b: Awaited<ReturnType<typeof page>>["backup"]) => boolean, seconds = 100) => {
    for (let i = 0; i < seconds * 2; i++) {
      const { backup } = await page();
      if (ok(backup)) return backup;
      await sleep(500);
    }
    throw new Error("The backup file did not come.");
  };

  it("a short password for the file is refused", async () => {
    const r = await call(await login(PHONES.superAdmin), "POST", "/system/backup", {
      zipPassword: "short",
      photos: true,
    });
    expect(r.status).toBe(400);
    expect(r.data.field).toBe("zipPassword");
  });

  it("makes the file, and gives it only after the login password, only to this login", async () => {
    const sa = await login(PHONES.superAdmin);
    if (!REAL_BOX) {
      rmSync(join(ASK, "request"), { recursive: true, force: true });
      writeFileSync(join(WHOLE, "out", "alive"), String(Math.floor(Date.now() / 1000)));
    }
    expect((await call(sa, "POST", "/system/backup", { zipPassword: ZIP_PASSWORD, photos: true })).status).toBe(200);
    expect((await call(sa, "POST", "/system/backup", { zipPassword: ZIP_PASSWORD, photos: true })).status).toBe(409);
    const content = "PK this plays the zip file";
    if (!REAL_BOX) {
      for (let i = 0; i < 100 && !existsSync(join(ASK, "request", "id")); i++) await sleep(300);
      const dir = join(ASK, "request");
      expect(readFileSync(join(dir, "password"), "utf8")).toBe(ZIP_PASSWORD);
      expect(existsSync(join(dir, "photos"))).toBe(true);
      expect(readdirSync(join(dir, "excel")).sort()).toEqual(["customers.xlsx", "payments.xlsx", "shipments.xlsx"]);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(join(dir, "excel", "shipments.xlsx"));
      const ws = wb.worksheets[0];
      expect(ws.rowCount).toBe((await testDb.shipment.count()) + 1);
      expect(ws.getRow(1).getCell(1).value).toBe("Code");
      expect(String(ws.getRow(2).getCell(1).value)).toMatch(/^[A-Z]{3}-\d+/);
      const id = readFileSync(join(dir, "id"), "utf8");
      rmSync(dir, { recursive: true });
      writeFileSync(join(WHOLE, "out", "full-backup_2026-12-28_1200.zip"), content);
      box(
        `id=${id}\nstate=done\nstep=test\nmessage=The file is ready.\nfile=full-backup_2026-12-28_1200.zip\nphotos=yes\n`,
      );
    }
    const { file } = await wait((b) => b.work.state === "done");
    expect(file.name).toMatch(/^full-backup_.*\.zip$/);

    expect((await call(sa, "POST", "/system/backup/open", { password: "not-it" })).status).toBe(400);
    expect((await call(sa, "GET", "/system/backup/file?ticket=guess")).status).toBe(403);
    const { url } = (await call(sa, "POST", "/system/backup/open", { password: PASSWORD })).data;
    const get = (headers: Record<string, string>) => fetch(BASE + url, { headers });
    expect((await get({})).status).toBe(401);
    expect((await get({ authorization: `Bearer ${await login(PHONES.owner)}` })).status).toBe(403);
    const all = await get({ authorization: `Bearer ${sa}` });
    expect(all.status).toBe(200);
    expect(all.headers.get("content-disposition")).toContain(file.name);
    const bytes = Buffer.from(await all.arrayBuffer());
    expect(bytes.length).toBe(file.bytes);
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
    // The internet stopped after 5 letters: go on from there.
    const rest = await get({ authorization: `Bearer ${sa}`, range: "bytes=5-" });
    expect(rest.status).toBe(206);
    expect(Buffer.from(await rest.arrayBuffer()).equals(bytes.subarray(5))).toBe(true);
  });

  it("the file can be deleted", async () => {
    const sa = await login(PHONES.superAdmin);
    expect((await call(sa, "DELETE", "/system/backup")).status).toBe(200);
    if (!REAL_BOX) {
      expect(existsSync(join(ASK, "delete"))).toBe(true);
      rmSync(join(ASK, "delete"));
      rmSync(join(WHOLE, "out", "full-backup_2026-12-28_1200.zip"));
      box("state=idle\n");
    }
    expect((await wait((b) => !b.file, 20)).file).toBeNull();
    expect((await call(sa, "POST", "/system/backup/open", { password: PASSWORD })).status).toBe(404);
  });
});
