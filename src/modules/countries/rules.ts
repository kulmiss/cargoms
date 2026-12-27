import { z } from "zod";
import { fail } from "@/lib/api";

const LENGTH = "Numbers after the phone code: from 4 to 13.";
const phoneNumbers = z.number(LENGTH).int(LENGTH).min(4, LENGTH).max(13, LENGTH);

/** The fields of a country, for "Add" and "Change". */
export const CountryFields = z.object({
  code: z
    .string()
    .length(2, "Country code has 2 letters, like ET.")
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2, "Please type the country name.").max(60, "The name is too long (60 letters max)."),
  phoneCode: z.string().regex(/^\+\d{1,4}$/, "Phone code looks like +251."),
  phoneLength: phoneNumbers,
  phoneLengthMax: phoneNumbers.nullish(),
  currencies: z
    .array(
      z
        .string()
        .length(3, "A money type has 3 letters, like USD.")
        .transform((s) => s.toUpperCase()),
    )
    .min(1, "Add at least one money type.")
    .transform((list) => [...new Set(list)]),
  // A wrong time zone would break every date of this country (and the saving of items). Only real ones.
  timeZone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone. Use one like Africa/Addis_Ababa."),
});

/** Checks "10 to 11". One length only (9 to 9) is saved as 9, with no "at most". */
export function phoneRange(c: { phoneLength: number; phoneLengthMax?: number | null }) {
  const max = c.phoneLengthMax ?? null;
  if (max !== null && max < c.phoneLength)
    fail(400, "Numbers after the phone code: write the small one first, like 10-11.");
  return { phoneLength: c.phoneLength, phoneLengthMax: max === c.phoneLength ? null : max };
}
