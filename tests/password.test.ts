// The password library was changed (speed hunt 2). Passwords that were saved with the old one must still work.
import { describe, it, expect, vi } from "vitest";
import bcrypt from "bcryptjs";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));
import { checkPassword, hashPassword } from "@/lib/auth";

const WORDS = ["demo1234", "ሰላም ለዓለም 123", "x".repeat(100), "a b\tc'\"\\"];

describe("passwords", () => {
  it("a password saved with the old library still works", async () => {
    for (const p of WORDS) {
      const old = bcrypt.hashSync(p, 10);
      expect(await checkPassword(p, old), p).toBe(true);
      expect(await checkPassword("?" + p, old), p).toBe(false);
    }
  });

  it("a new password works with both, and is as strong as before", async () => {
    for (const p of WORDS) {
      const now = await hashPassword(p);
      expect(now).toMatch(/^\$2b\$10\$/);
      expect(await checkPassword(p, now)).toBe(true);
      expect(bcrypt.compareSync(p, now)).toBe(true);
    }
  });

  it("a broken saved password is just wrong, not a crash", async () => {
    for (const bad of ["", "x", "$2b$10$short"]) expect(await checkPassword("demo1234", bad)).toBe(false);
  });

  it("checking many passwords does not stop the app", async () => {
    const saved = bcrypt.hashSync("demo1234", 10);
    let last = performance.now();
    let longest = 0;
    const clock = setInterval(() => {
      longest = Math.max(longest, performance.now() - last);
      last = performance.now();
    }, 5);
    await Promise.all(Array.from({ length: 10 }, () => checkPassword("demo1234", saved)));
    longest = Math.max(longest, performance.now() - last);
    clearInterval(clock);
    expect(longest).toBeLessThan(250); // the old library: about 700 ms
  });
});
