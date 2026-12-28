// The page "Update and backup": reading the answers of the helper, the closed system, and the rules for the zip file.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { isClosed } from "@/lib/updating";
import { isAlive, parseFields } from "@/modules/system/files";
import { byteRange, sizeText, zipPassword } from "@/modules/system/rules";

describe("the answers of the helper", () => {
  it("reads name=value lines, also with = in the value", () => {
    expect(parseFields("state=done\nmessage=a=b\n\nbad line\nto=\n")).toEqual({
      state: "done",
      message: "a=b",
      to: "",
    });
  });
  it("the helper is there only while its time is fresh", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ctl-"));
    mkdirSync(join(dir, "out"));
    const now = 1_800_000_000_000;
    expect(await isAlive(null, 45, now)).toBe(false);
    expect(await isAlive(dir, 45, now)).toBe(false);
    writeFileSync(join(dir, "out", "alive"), `${now / 1000 - 10}\n`);
    expect(await isAlive(dir, 45, now)).toBe(true);
    expect(await isAlive(dir, 45, now + 60_000)).toBe(false);
  });
});

describe("the closed system", () => {
  it("is closed while the file is there, and open again at most one second later", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ctl-"));
    mkdirSync(join(dir, "out"));
    const t = Date.now();
    expect(await isClosed(undefined, t)).toBe(false);
    expect(await isClosed(dir, t)).toBe(false);
    writeFileSync(join(dir, "out", "closed"), "");
    expect(await isClosed(dir, t + 1100)).toBe(true);
    rmSync(join(dir, "out", "closed"));
    expect(await isClosed(dir, t + 2200)).toBe(false);
  });
});

describe("the zip file", () => {
  it("needs a long password with normal letters", () => {
    expect(zipPassword.safeParse("short-one").success).toBe(false);
    expect(zipPassword.safeParse("two words & more 42").success).toBe(true);
    for (const bad of ["twelve-letters\nand-more", " space-at-the-start", "space-at-the-end ", "ሰላም ሰላም ሰላም ሰላም"])
      expect(zipPassword.safeParse(bad).success).toBe(false);
  });
  it("a download can go on where it stopped", () => {
    expect(byteRange(null, 100)).toBeNull();
    expect(byteRange("bytes=40-", 100)).toEqual({ start: 40, end: 99 });
    expect(byteRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(byteRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange("bytes=90-500", 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange("bytes=100-", 100)).toBe("bad");
    expect(byteRange("lines=1-2", 100)).toBeNull();
  });
  it("shows the size in easy words", () => {
    expect(sizeText(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(sizeText(2.25 * 1024 ** 3)).toBe("2.3 GB");
  });
});
