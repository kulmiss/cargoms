import { describe, expect, it, beforeAll } from "vitest";
import { createHmac } from "crypto";
import { validTwilioSignature } from "@/modules/messages/twilio";

import { fillText as fill } from "@/modules/messages/service";

describe("message texts", () => {
  it("fills in the words", () => {
    expect(fill("{company}: Your item {code} is ready at {branch}.", { company: "CargoMS", code: "ADD-12345", branch: "Bole" })).toBe("CargoMS: Your item ADD-12345 is ready at Bole.");
    expect(fill("Hi {unknown} there", {})).toBe("Hi there");
  });
  it("R20-1 a word like {constructor} or {toString} is not filled with program code", () => {
    expect(fill("Hi {constructor} {toString} {__proto__} there", { code: "X" })).toBe("Hi there");
  });
});

describe("Twilio delivery reports", () => {
  beforeAll(() => { process.env.TWILIO_AUTH_TOKEN = "test-token"; });
  it("accepts a real signature and refuses a fake one", () => {
    const url = "https://cargo.example.com/api/v1/messages/status";
    const params = { MessageSid: "SM123", MessageStatus: "delivered" };
    const data = url + Object.keys(params).sort().map((k) => k + (params as any)[k]).join("");
    const sig = createHmac("sha1", "test-token").update(data).digest("base64");
    expect(validTwilioSignature(url, params, sig)).toBe(true);
    expect(validTwilioSignature(url, { ...params, MessageStatus: "failed" }, sig)).toBe(false);
    expect(validTwilioSignature(url, params, null)).toBe(false);
  });
});
