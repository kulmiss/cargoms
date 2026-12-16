import { describe, expect, it } from "vitest";
import { compare, pageNumbers, rowText } from "@/lib/table";

describe("data table helpers", () => {
  it("shows all page numbers when there are few pages", () => {
    expect(pageNumbers(1, 1)).toEqual([1]);
    expect(pageNumbers(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("shows gaps (0) when there are many pages", () => {
    expect(pageNumbers(1, 20)).toEqual([1, 2, 0, 20]);
    expect(pageNumbers(10, 20)).toEqual([1, 0, 9, 10, 11, 0, 20]);
    expect(pageNumbers(20, 20)).toEqual([1, 0, 19, 20]);
    expect(pageNumbers(3, 20)).toEqual([1, 2, 3, 4, 0, 20]);
  });
  it("sorts numbers, text with numbers, and puts empty values last", () => {
    expect([10, 2, 33].sort(compare)).toEqual([2, 10, 33]);
    expect(["ADD-10", "ADD-9", "add-1"].sort(compare)).toEqual(["add-1", "ADD-9", "ADD-10"]);
    expect(["b", null, "a", ""].sort(compare)).toEqual(["a", "b", null, ""]);
  });
  it("finds text in a row but not in ids", () => {
    const t = rowText({ id: "x1", branchId: "b9", name: "Bole", city: { name: "Addis Ababa", code: "ADD" }, users: 3 });
    expect(t).toContain("Bole");
    expect(t).toContain("Addis Ababa");
    expect(t).not.toContain("x1");
    expect(t).not.toContain("b9");
  });
});
