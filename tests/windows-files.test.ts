import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";

// The 3 files for a Windows laptop. Windows cannot run here, so this only looks at the text of the files.
describe.each(["start.bat", "stop.bat", "update.bat"])("%s", (name) => {
  const text = readFileSync(name, "utf8");

  it("has Windows line ends on every line (with others, Windows can jump to a wrong place)", () => {
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });
  it("goes to its own folder, and lets Ubuntu do the work when the folder is inside Ubuntu", () => {
    expect(text).toContain('cd /d "%~dp0"');
    expect(text).toContain("wsl.localhost");
    expect(text).toContain("wsl$");
  });
  it("looks at each step, so it never says 'updated' or 'stopped' when that is not true", () => {
    const steps = text.split("\r\n").filter((l) => /^\s*%[A-Z]+%/.test(l));
    expect(steps.length).toBe(name === "update.bat" ? 2 : 1);
    for (const l of steps) expect(l).toMatch(/\|\| \($/);
  });
});
