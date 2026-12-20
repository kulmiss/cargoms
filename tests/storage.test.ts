// Security round 2, phase 4 (found by the Semgrep scan): the SVG logo check must be fast.
// A slow check ("ReDoS") on a small bad file could freeze the whole server for everyone.
import { describe, it, expect } from "vitest";
import { spawnSync } from "child_process";
import { sniffImage } from "@/lib/storage";

/** Runs the check in a separate process, so a frozen check can be stopped after 5 seconds. */
function timeCheck(svgText: string) {
  const code = `import("./src/lib/storage.ts").then(({ sniffImage }) => { const data = require("fs").readFileSync(0); const t = Date.now(); const r = sniffImage(data, true); console.log(JSON.stringify({ ms: Date.now() - t, r })); });`;
  const p = spawnSync(process.execPath, ["--import", "tsx", "-e", code], {
    input: svgText,
    timeout: 5000,
    encoding: "utf8",
  });
  if (p.error) return { ms: Infinity, r: "timed out" };
  return JSON.parse(p.stdout.trim().split("\n").pop()!);
}

describe("SVG logo check", () => {
  it("a 7 KB bad file is checked in under 1 second (does not freeze the server)", () => {
    const res = timeCheck("<!---->".repeat(1000) + "x");
    expect(res.ms).toBeLessThan(1000);
    expect(res.r).toBeNull();
  }, 15_000);
  it("a 200 KB file of comments is also fast", () => {
    const res = timeCheck("<!-- a -->\n".repeat(18000) + "<svg><script>x</script></svg>");
    expect(res.ms).toBeLessThan(1000);
    expect(res.r).toBeNull();
  }, 15_000);
  it("clean SVG logos are still accepted, also with comments and a doctype", () => {
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>'), true)).toBe(
      "image/svg+xml",
    );
    expect(
      sniffImage(Buffer.from('<?xml version="1.0"?>\n<!-- logo -->\n<!DOCTYPE svg>\n<svg viewBox="0 0 1 1"/>'), true),
    ).toBe("image/svg+xml");
  });
  it("bad SVG is still refused", () => {
    expect(sniffImage(Buffer.from('<svg onload="alert(1)"/>'), true)).toBeNull();
    expect(sniffImage(Buffer.from("<!-- x --><svg><script>1</script></svg>"), true)).toBeNull();
    expect(sniffImage(Buffer.from("<html><svg/></html>"), true)).toBeNull();
    expect(sniffImage(Buffer.from("<svg/>"), false)).toBeNull();
  });
});
