import { route, fail } from "@/lib/api";
import { emailReady } from "@/modules/email/config";
import { sendAgain } from "@/modules/email/queue";
import { notOnDemo, onlySuperAdmin } from "@/modules/email/rules";

// Send a failed email again.
export const POST = route({ perm: "settings.manage" }, async ({ user, params }) => {
  onlySuperAdmin(user);
  notOnDemo();
  if (!(await emailReady())) fail(400, "Emails are off. Turn them on first.");
  if (!(await sendAgain(params.id))) fail(409, "This email did not fail, or it was sent again already.");
  return { ok: true };
});
