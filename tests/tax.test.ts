// TIN and VAT: the math, the months of the report, and who has the right.
import { describe, expect, it } from "vitest";
import { addVat, taxOf, vatPercentOf } from "@/lib/tax";
import { monthOf, wholeMonths } from "@/lib/dates";
import { COMPANY_PERMS, READY_ROLES } from "@/lib/permissions";
import { topicsFor } from "@/modules/help/content";

describe("VAT", () => {
  it("comes on top, with 2 decimals", () => {
    expect(addVat(1000, 15)).toEqual({ vat: 150, total: 1150 });
    expect(addVat(900, 15)).toEqual({ vat: 135, total: 1035 });
    expect(addVat(33.33, 15)).toEqual({ vat: 5, total: 38.33 });
    expect(addVat(100, 7.5)).toEqual({ vat: 7.5, total: 107.5 });
  });
  it("is 0 when it is off, or when there is nothing to pay", () => {
    expect(addVat(1000, 0)).toEqual({ vat: 0, total: 1000 });
    expect(addVat(0, 15)).toEqual({ vat: 0, total: 0 });
    const all = { et: { tin: "1", vatNo: "2", vatOn: false, vatPercent: 15 } };
    expect(vatPercentOf(all, "et")).toBe(0);
    expect(vatPercentOf({ et: { ...all.et, vatOn: true } }, "et")).toBe(15);
    expect(vatPercentOf(all, "so")).toBe(0);
    expect(taxOf(all, "so")).toEqual({ tin: "", vatNo: "", vatOn: false, vatPercent: 0 });
  });
});

describe("months of the VAT report", () => {
  it("normal calendar: whole months, also in February of a leap year", () => {
    expect(wholeMonths("2026-11-27", "2026-12-26")).toEqual({ from: "2026-11-01", to: "2026-12-31" });
    expect(wholeMonths("2028-02-10", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(wholeMonths("9999-12-31", "9999-12-31").from).toBe("9999-12-01"); // it stopped the whole server before
    expect(monthOf("2026-12-26").name).toBe("Dec 2026");
  });
  it("Ethiopian calendar: Ethiopian months, also the short month Pagume", () => {
    expect(monthOf("2026-12-26", "ethiopian")).toMatchObject({ name: "Tahsas 2019", day: 17 });
    expect(wholeMonths("2026-12-26", "2026-12-26", "ethiopian")).toEqual({ from: "2026-12-10", to: "2027-01-08" });
    // Pagume 2018 has 5 days: 6 to 10 September 2026. The new year starts on 11 September.
    expect(wholeMonths("2026-09-08", "2026-09-08", "ethiopian")).toEqual({ from: "2026-09-06", to: "2026-09-10" });
    expect(monthOf("2026-09-11", "ethiopian")).toMatchObject({ name: "Meskerem 2019", day: 1 });
  });
});

it("only the super admin has the right at first, and it is a company-wide right", () => {
  const have = READY_ROLES.filter((r) => r.permissions.includes("tax.manage")).map((r) => r.key);
  expect(have).toEqual(["super_admin"]);
  expect(COMPANY_PERMS).toContain("tax.manage");
  const ids = topicsFor({ can: (p) => p === "tax.manage", on: () => true, isOwner: false }).map((t) => t.id);
  expect(ids).toContain("tax");
  expect(ids).not.toContain("settings");
});
