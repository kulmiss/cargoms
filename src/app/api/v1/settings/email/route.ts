import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { canLockSecrets } from "@/lib/secret-box";
import { emailReady, getEmailConfig, removeEmailConfig, saveEmailConfig } from "@/modules/email/config";
import { providerOf, PROVIDERS, type ProviderKey } from "@/modules/email/providers";
import { emailAddress, notOnDemo, onlySuperAdmin } from "@/modules/email/rules";

// Settings > Email: the account that sends reports and alerts. Only the super admin can see or change it.

async function view() {
  // The password itself is never sent to the browser. The screen only knows that one is saved.
  const { password, ...c } = await getEmailConfig();
  return { ...c, hasPassword: !!password, canSave: canLockSecrets(), ready: await emailReady() };
}

export const GET = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  return view();
});

const Schema = z
  .object({
    on: z.boolean(),
    provider: z.enum(PROVIDERS.map((p) => p.key) as [ProviderKey, ...ProviderKey[]]),
    host: z.string().trim().toLowerCase().max(200),
    port: z
      .number({ error: "Port: please type a number, like 465." })
      .int("Port: please type a whole number.")
      .min(1, "Port: please type a number, like 465.")
      .max(65535, "Port: please type a number, like 465."),
    user: z.string().trim().max(200, "The login is too long."),
    password: z.string().trim().max(500, "The password is too long."),
    from: emailAddress.refine((v) => v !== "", "Please type the email address that sends the emails."),
    fromName: z
      .string()
      .trim()
      .max(60, "The name is too long (60 letters max).")
      .regex(/^[^\r\n<>"]*$/, 'The name can not have < > or ".'),
    replyTo: emailAddress,
  })
  // A quick choice brings its own server, so a wrong one can not be saved with it.
  .transform((v) => {
    const p = providerOf(v.provider);
    return {
      ...v,
      ...(p.host ? { host: p.host, port: p.port } : {}),
      user: p.login === "address" ? v.from : v.user,
      // Google shows an App password in 4 groups with spaces between them.
      password: p.key === "gmail" ? v.password.replace(/\s/g, "") : v.password,
    };
  })
  .superRefine((v, ctx) => {
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(v.host))
      ctx.addIssue({ code: "custom", path: ["host"], message: "Server: it looks like smtp.company.com." });
    if (!v.user) ctx.addIssue({ code: "custom", path: ["user"], message: "Please type the login." });
  });

export const PUT = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  notOnDemo();
  const data = await body(req, Schema);
  if (!canLockSecrets())
    fail(
      400,
      "The server needs SETTINGS_KEY (16 letters or more) to keep the password safe. With Docker, update and start the system again: it makes the key by itself. Without Docker, add it to the .env file, start again, then save.",
    );
  const before = await getEmailConfig();
  const typed = data.password !== "";
  // No password typed: keep the saved one. It must belong to the same account, or it would go to another company.
  if (!typed) {
    if (!before.password || before.host !== data.host || before.user !== data.user)
      fail(400, `Please type: ${providerOf(data.provider).secret}.`, "password");
    data.password = before.password;
  }
  await saveEmailConfig(data);
  // Never write the password in the activity log. Only say if it changed.
  const { password: _a, saved: _b, passwordUnreadable: _c, ...was } = before;
  const { password: _d, ...now } = data;
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "email",
    summary: `Changed the email account${typed && data.password !== before.password ? " (new password)" : ""}. Emails: ${data.on ? "on" : "off"}.`,
    before: was,
    after: now,
    branchId: null,
  });
  return view();
});

export const DELETE = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  const { password: _a, saved: _b, passwordUnreadable: _c, ...was } = await getEmailConfig();
  await removeEmailConfig();
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "email",
    summary: "Removed the email account from Settings. No emails go out.",
    before: was,
    branchId: null,
  });
  return view();
});
