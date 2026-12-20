import { describe, expect, it } from "vitest";
import { parseScan } from "@/modules/scan/parse";
import { normalizePhone, matchPhone, maskPhone } from "@/lib/phone";
import { toEthiopian, dayKey, startOfLocalDay } from "@/lib/dates";
import { boxPrice, round2, toNum } from "@/lib/money";
import { forbiddenHits } from "@/lib/rules";
import { newCaptcha, checkCaptcha, addWrong, needsCaptcha, clearWrong } from "@/modules/tracking/guard";
import { hasPerm } from "./helpers";

const ET = { phoneCode: "+251", phoneLength: 9 };
const KE = { phoneCode: "+254", phoneLength: 9 };

describe("scan reading", () => {
  it("reads our QR sticker link", () => {
    expect(parseScan("https://cargo.example.com/t/ADD-48213?b=2")).toEqual({ code: "ADD-48213", box: 2 });
  });
  it("reads typed codes", () => {
    expect(parseScan("ADD-48213")).toEqual({ code: "ADD-48213", box: null });
    // R9-1: a USB scanner with Caps Lock on sends the sticker link in capital letters.
    expect(parseScan("HTTPS://CARGO.EXAMPLE.COM/T/ADD-48213?B=2")).toEqual({ code: "ADD-48213", box: 2 });
    expect(parseScan("add48213/3")).toEqual({ code: "ADD-48213", box: 3 });
    expect(parseScan(" dir-12345-1 ")).toEqual({ code: "DIR-12345", box: 1 });
  });
  it("says no to bad input", () => {
    expect(parseScan("")).toBeNull();
    expect(parseScan("hello")).toBeNull();
    expect(parseScan("https://example.com/other")).toBeNull();
  });
});

describe("phone numbers", () => {
  it("adds the country code", () => {
    expect(normalizePhone("0911 22 33 44", ET)).toBe("+251911223344");
    expect(normalizePhone("911223344", ET)).toBe("+251911223344");
    // R13-2: the 0 typed after the country code (very common): +251 0911 223 344 and 00251 0911...
    expect(normalizePhone("+251 0911223344", ET)).toBe("+251911223344");
    expect(normalizePhone("002510911223344", ET)).toBe("+251911223344");
    expect(normalizePhone("+251-911-223344", ET)).toBe("+251911223344");
    expect(normalizePhone("00251911223344", ET)).toBe("+251911223344");
  });
  it("says no to wrong length or wrong country", () => {
    expect(normalizePhone("09112233", ET)).toBeNull();
    expect(normalizePhone("+254712345678", ET)).toBeNull();
  });
  it("finds the country from a full number", () => {
    expect(matchPhone("+254712345678", [ET, KE])).toBe("+254712345678");
    expect(matchPhone("0712345678", [ET, KE])).toBeNull();
  });
  it("hides the middle of a phone", () => {
    expect(maskPhone("+251911223344")).toBe("+251911***344");
  });
});

describe("dates", () => {
  it("changes to the Ethiopian calendar", () => {
    // 12 September 2023 = 1 Meskerem 2016 (Ethiopian new year after a leap year)
    expect(toEthiopian(2023, 9, 12)).toMatchObject({ year: 2016, month: 1, day: 1 });
    // 7 January 2024 = 28 Tahsas 2016 (Ethiopian Christmas)
    expect(toEthiopian(2024, 1, 7)).toMatchObject({ year: 2016, month: 4, day: 28 });
  });
  it("uses the branch local day", () => {
    const late = new Date("2026-12-13T22:30:00Z"); // 01:30 next day in Addis Ababa
    expect(dayKey(late, "Africa/Addis_Ababa")).toBe("2026-12-14");
    expect(dayKey(late, "UTC")).toBe("2026-12-13");
    expect(startOfLocalDay("Africa/Addis_Ababa", late).toISOString()).toBe("2026-12-13T21:00:00.000Z");
  });
});

describe("money", () => {
  it("prices a box", () => {
    expect(boxPrice({ categoryId: "c", mode: "ITEM", amount: 150 })).toBe(150);
    expect(boxPrice({ categoryId: "c", mode: "KG", amount: 120.5, weightKg: 2.5 })).toBe(301.25);
    expect(boxPrice({ categoryId: "c", mode: "KG", amount: 120, weightKg: null })).toBeNull();
    expect(boxPrice({ categoryId: "c", mode: "FIXED", amount: null })).toBeNull();
  });
  it("rounds money right", () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(toNum("12.50")).toBe(12.5);
    expect(toNum(null)).toBe(0);
  });
});

describe("forbidden items", () => {
  const list = ["Drugs (medicine without paper)", "Weapons", "Gold, cash"];
  it("finds forbidden words", () => {
    expect(forbiddenHits("Some drugs and clothes", list)).toEqual(["Drugs (medicine without paper)"]);
    expect(forbiddenHits("A gold ring", list)).toEqual(["Gold, cash"]);
  });
  it("lets normal items pass", () => {
    expect(forbiddenHits("Shoes and clothes", list)).toEqual([]);
  });
});

describe("tracking page guard", () => {
  it("asks for a sum after 5 wrong codes", () => {
    const ip = "test-ip";
    clearWrong(ip);
    for (let i = 0; i < 4; i++) addWrong(ip);
    expect(needsCaptcha(ip)).toBe(false);
    addWrong(ip);
    expect(needsCaptcha(ip)).toBe(true);
    clearWrong(ip);
    expect(needsCaptcha(ip)).toBe(false);
  });
  it("checks the sum answer", () => {
    const c = newCaptcha();
    const [a, b] = c.question.split(" + ").map(Number);
    expect(checkCaptcha(c.token, String(a + b))).toBe(true);
    expect(checkCaptcha(c.token, String(a + b + 1))).toBe(false);
    expect(checkCaptcha("123.bad", "5")).toBe(false);
  });
});

describe("ready roles", () => {
  it("counter worker cannot do owner things", () => {
    expect(hasPerm("COUNTER", "shipments.create")).toBe(true);
    expect(hasPerm("COUNTER", "features.manage")).toBe(false);
    expect(hasPerm("COUNTER", "requests.decide")).toBe(false);
  });
  it("owner cannot switch features (super admin only)", () => {
    expect(hasPerm("OWNER", "features.manage")).toBe(false);
    expect(hasPerm("OWNER", "reports.export")).toBe(true);
  });
  it("driver only drives: no money, no prices, no customers", () => {
    expect(hasPerm("DRIVER", "trips.drive")).toBe(true);
    for (const p of ["payments.take", "shipments.view", "customers.view", "prices.manage", "moneycheck.do", "scan.do"])
      expect(hasPerm("DRIVER", p)).toBe(false);
    expect(hasPerm("OWNER", "trips.drive")).toBe(false);
  });
});
