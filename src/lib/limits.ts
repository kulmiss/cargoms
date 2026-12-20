import { z } from "zod";
import { isOurFile } from "./storage";

// Limits for what people can type. They stop very big numbers and very long text
// (the database cannot keep money over 999,999,999,999.99, and long text breaks receipts).

export const MAX_MONEY = 1_000_000_000; // 1 billion in any money type
export const MAX_NAME = 100; // names of people
export const MAX_TEXT = 200; // what is inside a box, reasons

/** A money amount: 0 or more, not too big. */
export const money = (what = "This amount") =>
  z.coerce
    .number({ message: `${what} must be a number.` })
    .min(0, `${what} cannot be less than 0.`)
    .max(MAX_MONEY, `${what} is too big.`);

/** A photo link: must be a file uploaded to our own system. */
export const photoUrl = () =>
  z
    .string()
    .max(500)
    .nullable()
    .optional()
    .refine((u) => isOurFile(u), "Bad photo. Please take the photo again.");

export const personName = (msg: string) =>
  z.string().trim().min(2, msg).max(MAX_NAME, `The name is too long (${MAX_NAME} letters max).`);
