// Security round 2, phase 3: authenticator app codes (TOTP, the standard RFC 6238).
import { describe, it, expect } from "vitest";
import { base32Decode, base32Encode, newTotpSecret, totpCode, totpStepFor, otpauthUrl } from "@/lib/totp";

// Official test secret from RFC 6238 ("12345678901234567890"), 6 digits.
const RFC = base32Encode(Buffer.from("12345678901234567890"));

describe("authenticator codes", () => {
  it("match the official RFC 6238 examples", () => {
    expect(totpCode(RFC, 59_000)).toBe("287082");
    expect(totpCode(RFC, 1111111109_000)).toBe("081804");
    expect(totpCode(RFC, 1234567890_000)).toBe("005924");
    expect(totpCode(RFC, 2000000000_000)).toBe("279037");
  });
  it("base32 goes back and forth", () => {
    const b = Buffer.from("hello cargo");
    expect(base32Decode(base32Encode(b)).equals(b)).toBe(true);
  });
  it("accepts the code now, 30 seconds before or after, and nothing else", () => {
    const s = newTotpSecret();
    const now = 1_800_000_000_000;
    expect(totpStepFor(s, totpCode(s, now), now)).toBe(Math.floor(now / 30000));
    expect(totpStepFor(s, totpCode(s, now - 30000), now)).not.toBeNull();
    expect(totpStepFor(s, totpCode(s, now + 30000), now)).not.toBeNull();
    expect(totpStepFor(s, totpCode(s, now - 90000), now)).toBeNull();
    expect(totpStepFor(s, "12345", now)).toBeNull();
    expect(totpStepFor(s, "abcdef", now)).toBeNull();
  });
  it("makes a strong secret and an app link", () => {
    const s = newTotpSecret();
    expect(base32Decode(s).length).toBe(20);
    expect(otpauthUrl(s, "+251911000001", "Cargo Co")).toBe(
      `otpauth://totp/Cargo%20Co:%2B251911000001?secret=${s}&issuer=Cargo%20Co&algorithm=SHA1&digits=6&period=30`,
    );
  });
});
