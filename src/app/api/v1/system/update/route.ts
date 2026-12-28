import { z } from "zod";
import { body, route } from "@/lib/api";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import { confirmPassword } from "@/modules/auth/confirm-password";
import { notOnDemo, startUpdate } from "@/modules/system/service";

const Schema = z.object({
  password: z.string().min(1, "Type your password."),
  version: z.string().regex(/^[0-9a-f]{40}$/, "Please look for a new version again."),
});

// "Update now": the update helper on the server does the work.
export const POST = route({ perm: ONLY_SUPER_ADMIN }, async ({ req, user }) => {
  notOnDemo();
  const { password, version } = await body(req, Schema);
  await confirmPassword(user, password, req);
  await startUpdate(user, version);
});
