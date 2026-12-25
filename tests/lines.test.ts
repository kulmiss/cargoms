// The helper for jobs that do a few things at the same time (messages, reminders).
import { describe, it, expect, vi } from "vitest";
import { inLines } from "@/lib/lines";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("inLines", () => {
  it("does each thing one time, and never more than the lines at the same moment", async () => {
    let now = 0;
    let most = 0;
    const done: number[] = [];
    const list = Array.from({ length: 12 }, (_, i) => i);
    const n = await inLines(
      list,
      async (x) => {
        most = Math.max(most, ++now);
        await wait(5);
        now--;
        done.push(x);
      },
      { lines: 5 },
    );
    expect(n).toBe(12);
    expect(most).toBe(5);
    expect(done.sort((a, b) => a - b)).toEqual(list);
  });

  it("starts no new ones when the time is over", async () => {
    const n = await inLines(Array(50).fill(0), () => wait(30), { lines: 2, seconds: 0.05 });
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThan(10);
  });

  it("one that fails does not stop the others", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    let ok = 0;
    await inLines([1, 2, 3], async (x) => {
      if (x === 1) throw new Error("no");
      ok++;
    });
    expect(ok).toBe(2);
    quiet.mockRestore();
  });
});
