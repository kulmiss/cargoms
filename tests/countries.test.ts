// The list of all countries, and the phone check for countries with more than one phone length.
import { describe, expect, it } from "vitest";
import { KNOWN_COUNTRIES } from "@/lib/countries";
import { normalizePhone, phoneSize } from "@/lib/phone";
import { CountryFields, phoneRange } from "@/modules/countries/rules";

const rule = (code: string) => KNOWN_COUNTRIES.find((c) => c.code === code)!;

describe("the list of countries", () => {
  it("has all countries, each one time, and each can be saved as it is", () => {
    expect(KNOWN_COUNTRIES.length).toBeGreaterThan(240);
    expect(new Set(KNOWN_COUNTRIES.map((c) => c.code)).size).toBe(KNOWN_COUNTRIES.length);
    expect(new Set(KNOWN_COUNTRIES.map((c) => c.name)).size).toBe(KNOWN_COUNTRIES.length);
    for (const c of KNOWN_COUNTRIES) {
      expect(CountryFields.safeParse(c).success, c.name).toBe(true);
      expect(phoneRange(c), c.name).toEqual({ phoneLength: c.phoneLength, phoneLengthMax: c.phoneLengthMax });
    }
  });

  it("keeps the values of the countries the company uses", () => {
    expect(rule("SO")).toMatchObject({ phoneCode: "+252", phoneLength: 9, currencies: ["USD", "SOS"] });
    expect(rule("DJ")).toMatchObject({ phoneLength: 8, phoneLengthMax: null, currencies: ["DJF", "USD"] });
  });
});

describe("phone numbers with more than one length", () => {
  it("Germany: 10 and 11 numbers are right, 9 and 12 are not", () => {
    const de = rule("DE");
    expect(phoneSize(de)).toBe("10 to 11");
    expect(normalizePhone("0151 2345 6789", de)).toBe("+4915123456789");
    expect(normalizePhone("0170 123 4567", de)).toBe("+491701234567");
    expect(normalizePhone("+49 (0)170 123 4567", de)).toBe("+491701234567");
    expect(normalizePhone("49 170 123 4567", de)).toBe("+491701234567");
    expect(normalizePhone("0170 123 456", de)).toBeNull();
    expect(normalizePhone("0151 2345 67890", de)).toBeNull();
  });

  it("Ivory Coast and Italy: the first 0 is a real part of the number", () => {
    expect(normalizePhone("07 12 34 56 78", rule("CI"))).toBe("+2250712345678");
    expect(normalizePhone("+225 07 12 34 56 78", rule("CI"))).toBe("+2250712345678");
    expect(normalizePhone("06 1234 5678", rule("IT"))).toBe("+390612345678");
  });

  it("one length is shown and saved as one number; a wrong order is stopped", () => {
    expect(phoneSize({ phoneCode: "+251", phoneLength: 9, phoneLengthMax: null })).toBe("9");
    expect(phoneRange({ phoneLength: 9, phoneLengthMax: 9 }).phoneLengthMax).toBeNull();
    expect(() => phoneRange({ phoneLength: 11, phoneLengthMax: 10 })).toThrow(/small one first/);
  });
});
