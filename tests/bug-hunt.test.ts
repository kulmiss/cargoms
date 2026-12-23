import { describe, it, expect } from "vitest";
import { execFileSync } from "child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, utimesSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { typedNumber } from "../src/lib/money";
import { changedPrice } from "../src/lib/price-change";

describe("numbers that people type", () => {
  it.each([
    ["", null],
    ["  ", null],
    [null, null],
    ["1,000", 1000],
    ["1,234,567.50", 1234567.5],
    ["12,5", 12.5],
    ["0,500", 0.5],
    ["12.5", 12.5],
    [".5", 0.5],
    ["1 000", 1000],
    ["-50", -50],
    [7, 7],
  ])("%j is %j", (typed, n) => expect(typedNumber(typed)).toBe(n));
  it.each(["abc", "1,00,0", "12.5.1", "5kg", "1.000,50", ","])("%j is not a clear number", (t) =>
    expect(typedNumber(t)).toBeNaN(),
  );
});

describe("change all prices: rounding never turns the change around", () => {
  it("lowering never makes a price higher", () => {
    expect(changedPrice(6.5, -5, 10)).toBe(6.5);
    expect(changedPrice(2, -5, 10)).toBe(2);
    expect(changedPrice(100, -10, 10)).toBe(90);
  });
  it("raising never makes a price lower", () => {
    expect(changedPrice(14, 5, 10)).toBe(14);
    expect(changedPrice(100, 5, 1)).toBe(105);
  });
});

describe("second backup copy", () => {
  /** Runs docker/backup.sh one time with a fake pg_dump. The second folder has a copy that is 40 days old. */
  function run(dumpWorks: boolean, bucket = "") {
    const d = mkdtempSync(join(tmpdir(), "bk-run-"));
    for (const x of ["bin", "backups", "copy"]) mkdirSync(join(d, x));
    const tool = (name: string, text: string) => {
      writeFileSync(join(d, "bin", name), `#!/bin/sh\n${text}\n`);
      chmodSync(join(d, "bin", name), 0o755);
    };
    tool("pg_dump", dumpWorks ? "echo data" : "exit 1");
    tool("pg_restore", "exit 0");
    tool("rclone", `echo "$1" >> "${d}/rclone.log"`);
    writeFileSync(join(d, "rclone.log"), "");
    const old = new Date(Date.now() - 40 * 864e5);
    writeFileSync(join(d, "copy", "cargoms_old.dump"), "good");
    utimesSync(join(d, "copy", "cargoms_old.dump"), old, old);
    writeFileSync(join(d, "backups", "last-backup.json"), '{"copyGoodAt":"2026-01-01T00:00:00Z"}');
    execFileSync("sh", ["docker/backup.sh"], {
      stdio: "ignore",
      env: {
        ...process.env,
        PATH: `${join(d, "bin")}:${process.env.PATH}`,
        ONCE: "1",
        BACKUP_DIR: join(d, "backups"),
        COPY_DIR: join(d, "copy"),
        COPY_TO_FOLDER: "yes",
        COPY_BUCKET: bucket,
        UPLOADS_DIRS: "",
        DATABASES: "cargoms",
      },
    });
    return {
      files: readdirSync(join(d, "copy")),
      cloud: readFileSync(join(d, "rclone.log"), "utf8").trim().split("\n"),
      status: JSON.parse(readFileSync(join(d, "backups", "last-backup.json"), "utf8")),
    };
  }
  it("the backup fails: the old good copies stay (folder and cloud), and it does not count as a new copy", () => {
    const r = run(false, "bucket");
    expect(r.files).toEqual(["cargoms_old.dump"]);
    expect(r.cloud).toEqual(["copy"]);
    expect(r.status).toMatchObject({ ok: false, copyGoodAt: "2026-01-01T00:00:00Z" });
  });
  it("the backup works: the new copy is sent and the old one is removed", () => {
    const r = run(true, "bucket");
    expect(r.files).toHaveLength(1);
    expect(r.files[0]).not.toBe("cargoms_old.dump");
    expect(r.cloud).toEqual(["copy", "delete"]);
    expect(r.status).toMatchObject({ ok: true, copy: "ok" });
    expect(r.status.copyGoodAt).not.toBe("2026-01-01T00:00:00Z");
  });
});
