import { z } from "zod";
import { body, route } from "@/lib/api";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import { confirmPassword } from "@/modules/auth/confirm-password";
import { notOnDemo, openBackup } from "@/modules/system/service";

const Schema = z.object({ password: z.string().min(1, "Type your password.") });

// The login password again, then the address of the download.
export const POST = route({ perm: ONLY_SUPER_ADMIN }, async ({ req, user }) => {
  notOnDemo();
  await confirmPassword(user, (await body(req, Schema)).password, req);
  return openBackup(user);
});
