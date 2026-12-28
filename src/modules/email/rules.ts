import { z } from "zod";
import { fail } from "@/lib/api";

/** An email address, or "" for none. Small letters, so the same address is always written the same way. */
export const emailAddress = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, "The email address is too long.")
  .refine(
    (v) => v === "" || z.email().safeParse(v).success,
    "This is not an email address. It looks like name@company.com.",
  );

export function onlySuperAdmin(user: { isSuperAdmin: boolean }) {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can see or change the email account.");
}

/** The demo website shares its login with everybody. Nobody may send emails from there. */
export function notOnDemo() {
  if (process.env.DEMO_MODE === "true") fail(403, "This does not work on the demo website.");
}
