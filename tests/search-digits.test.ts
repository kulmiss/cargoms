import { expect, test } from "vitest";
import { searchDigits } from "@/lib/phone";

test.each([
  ["0912345678", "912345678"],
  ["+251 912 345 678", "251912345678"],
  ["00251912345678", "251912345678"],
  ["678", "678"], // the last numbers of a phone
  ["Abebe 0912345678", "912345678"],
  ["ADD-66929", ""], // an item code
  ["Speedsender my2n6z4p", ""], // a name with some numbers
  ["አበበ 123", ""],
  ["Abebe", ""],
])("the phone numbers in %s", (typed, digits) => {
  expect(searchDigits(typed)).toBe(digits);
});
