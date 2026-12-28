// When does docker/backup.sh make a backup? The real script runs here, with a fake database and short times.
import { describe, it, expect, afterEach } from "vitest";
import { spawn, type ChildProcess } from "child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const HOUR = 3_600_000;
const running: ChildProcess[] = [];
afterEach(() => {
  for (const p of running.splice(0)) if (p.pid) process.kill(-p.pid, "SIGKILL");
});

/** Starts the backup box. lastGood = how many hours ago the last good backup was (null = never). */
function start(lastGood: number | null, env: Record<string, string> = {}) {
  const d = mkdtempSync(join(tmpdir(), "bk-times-"));
  for (const x of ["bin", "backups", "uploads"]) mkdirSync(join(d, x));
  const tool = (name: string, text: string) => {
    writeFileSync(join(d, "bin", name), `#!/bin/sh\n${text}\n`);
    chmodSync(join(d, "bin", name), 0o755);
  };
  tool("pg_dump", `echo x >> "${d}/dumps"; [ ! -f "${d}/broken" ] && echo data`);
  tool("pg_restore", "exit 0");
  tool("pg_isready", `[ ! -f "${d}/db-off" ]`);
  const status = join(d, "backups", "last-backup.json");
  const setLast = (hours: number, ok = true) =>
    writeFileSync(status, JSON.stringify({ ok, lastGoodAt: new Date(Date.now() - hours * HOUR).toISOString() }));
  if (lastGood != null) setLast(lastGood);
  const flag = (name: string, on: boolean) =>
    on ? writeFileSync(join(d, name), "") : rmSync(join(d, name), { force: true });
  return {
    setLast,
    flag,
    run: () =>
      running.push(
        spawn("sh", ["docker/backup.sh"], {
          stdio: "ignore",
          detached: true,
          env: {
            ...process.env,
            PATH: `${join(d, "bin")}:${process.env.PATH}`,
            BACKUP_DIR: join(d, "backups"),
            UPLOADS_DIRS: join(d, "uploads"),
            DATABASES: "cargoms",
            COPY_TO_FOLDER: "",
            COPY_BUCKET: "",
            BACKUP_PASSWORD: "",
            LOOK_EVERY: "0.1",
            ...env,
          },
        }),
      ),
    dumps: () => (existsSync(join(d, "dumps")) ? readFileSync(join(d, "dumps"), "utf8").trim().split("\n").length : 0),
    photos: () => readdirSync(join(d, "backups")).filter((n) => n.startsWith("photos-")).length,
    good: () => existsSync(status) && JSON.parse(readFileSync(status, "utf8")).ok === true,
  };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = (f: () => boolean) => expect.poll(f, { timeout: 8000, interval: 50 }).toBe(true);

describe("the time of the daily backup", { timeout: 20_000 }, () => {
  it("no backup yet: it makes one at once, and only one", async () => {
    const b = start(null);
    b.run();
    await until(() => b.good());
    await wait(800);
    expect(b.dumps()).toBe(1);
  });

  it("the last good one is 5 hours old: nothing. The computer sleeps, and it is 25 hours old: it makes one", async () => {
    const b = start(5);
    b.run();
    await wait(800);
    expect(b.dumps()).toBe(0);
    b.setLast(25);
    await until(() => b.dumps() === 1);
    await wait(500);
    expect(b.dumps()).toBe(1);
  });

  it("the last try failed (from the update button), the last good one is 5 hours old: it tries again", async () => {
    const b = start(5);
    b.setLast(5, false);
    b.run();
    await until(() => b.dumps() === 1 && b.good());
  });

  it("the clock was wrong and the last backup is in the future: it makes one", async () => {
    const b = start(-48);
    b.run();
    await until(() => b.dumps() === 1);
  });

  it("the database is still starting: it waits, and does not fail", async () => {
    const b = start(30);
    b.flag("db-off", true);
    b.run();
    await wait(800);
    expect(b.dumps()).toBe(0);
    b.flag("db-off", false);
    await until(() => b.dumps() === 1 && b.good());
  });

  it("it failed: it does not try all the time, but again after a while. The photos are not copied again", async () => {
    const b = start(30, { RETRY_FIRST: "2", RETRY_LATER: "2" });
    b.flag("broken", true);
    b.run();
    await until(() => b.dumps() === 1);
    await wait(700);
    expect(b.dumps()).toBe(1);
    await until(() => b.dumps() === 2);
    b.flag("broken", false);
    await until(() => b.dumps() === 3 && b.good());
    expect(b.photos()).toBe(1);
  });
});
