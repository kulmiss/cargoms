import { describe, expect, it, beforeEach } from "vitest";
import { canLockSecrets, lockSecret, openSecret } from "@/lib/secret-box";

// The Twilio token is locked (encrypted) before it goes into the database.
describe("secret box", () => {
  beforeEach(() => {
    process.env.SETTINGS_KEY = "a-test-key-that-is-long-enough-1234";
  });

  it("locks and opens a secret again", () => {
    const locked = lockSecret("my-twilio-token");
    expect(locked).not.toContain("my-twilio-token");
    expect(openSecret(locked)).toBe("my-twilio-token");
  });
  it("the same secret locked twice looks different (random start)", () => {
    expect(lockSecret("x")).not.toBe(lockSecret("x"));
  });
  it("a different key cannot open it", () => {
    const locked = lockSecret("my-twilio-token");
    process.env.SETTINGS_KEY = "another-key-that-is-long-enough-5678";
    expect(openSecret(locked)).toBeNull();
  });
  it("a changed (broken) secret cannot be opened", () => {
    const locked = lockSecret("my-twilio-token");
    const bad = locked.slice(0, -4) + (locked.endsWith("AAAA") ? "BBBB" : "AAAA");
    expect(openSecret(bad)).toBeNull();
  });
  it("no key or a short key: we cannot lock", () => {
    delete process.env.SETTINGS_KEY;
    expect(canLockSecrets()).toBe(false);
    expect(() => lockSecret("x")).toThrow();
    process.env.SETTINGS_KEY = "short";
    expect(canLockSecrets()).toBe(false);
  });
});
