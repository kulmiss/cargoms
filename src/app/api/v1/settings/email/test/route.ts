import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { getEmailConfig } from "@/modules/email/config";
import { makePage } from "@/modules/email/people";
import { emailAddress, notOnDemo, onlySuperAdmin } from "@/modules/email/rules";
import { sendWaiting } from "@/modules/email/queue";
import { openMailer } from "@/modules/email/smtp";

const Schema = z.object({ to: emailAddress.refine((v) => v !== "", "Please type an email address for the test.") });

// Settings > Email, "Send a test". The person waits for the answer, so the email does not go through the list.
// It also works while emails are OFF: first test, then turn it on.
export const POST = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  notOnDemo();
  const { to } = await body(req, Schema);
  const c = await getEmailConfig();
  if (!c.saved || !c.password) fail(400, "Please save the email account first.");
  const title = "Test: emails work";
  const mail = {
    to,
    subject: title,
    ...(await makePage(
      title,
      [
        { kind: "note", tone: "ok", text: "This is a test. The system can send emails." },
        {
          kind: "text",
          text: "Is this email in your spam folder? Then open it there and press Not spam. Later, an address with your own domain name helps.",
        },
      ],
      "always",
    )),
  };
  const mailer = openMailer(c);
  const problem = await mailer.send(mail).finally(() => mailer.close());
  if (!problem) sendWaiting();
  await db.emailLog.create({
    data: {
      ...mail,
      kind: "TEST",
      userId: user.id,
      tries: 1,
      ...(problem ? { status: "FAILED", error: problem.text } : { status: "SENT", sentAt: new Date() }),
    },
  });
  return problem ? { ok: false as const, error: problem.text } : { ok: true as const };
});
