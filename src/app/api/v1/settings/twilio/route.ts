import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { canLockSecrets } from "@/lib/secret-box";
import { getTwilioConfig, saveTwilioConfig } from "@/modules/messages/twilio-config";
import { channelsReady } from "@/modules/messages/twilio";

// Settings > Messages (Twilio). Only the super admin can see or change these keys.
// The owner and everybody else get "not allowed".

function onlySuperAdmin(user: { isSuperAdmin: boolean }) {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can see or change the Twilio keys.");
}

async function view() {
  const c = await getTwilioConfig();
  return {
    on: c.on,
    source: c.source,
    accountSid: c.accountSid,
    // The token itself is never sent to the browser. Before, it was: also the one from the .env file.
    // Anyone at the super admin's open computer could read it. Now the screen only knows that one is saved.
    authToken: "",
    hasToken: !!c.authToken,
    smsFrom: c.smsFrom,
    whatsappFrom: c.whatsappFrom,
    templates: c.templates,
    tokenUnreadable: c.tokenUnreadable,
    canSave: canLockSecrets(),
    ready: await channelsReady(),
  };
}

export const GET = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  return view();
});

const phone = /^\+\d{8,15}$/;
const templateId = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || /^HX[0-9a-zA-Z]{32}$/.test(v),
    "A template ID starts with HX and has 34 letters and numbers.",
  );
const Schema = z
  .object({
    on: z.boolean(),
    accountSid: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || /^AC[0-9a-zA-Z]{32}$/.test(v),
        "The Account SID starts with AC and has 34 letters and numbers.",
      ),
    authToken: z.string().trim().max(200, "The Auth Token is too long."),
    smsFrom: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || phone.test(v) || /^MG[0-9a-zA-Z]{32}$/.test(v),
        "SMS from: type a phone like +15005550006, or a Messaging Service SID (starts with MG).",
      ),
    whatsappFrom: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || phone.test(v.replace(/^whatsapp:/, "")),
        "WhatsApp from: type a phone like +14155238886.",
      ),
    templates: z.object({
      SAVED_SENDER: templateId,
      SAVED_RECEIVER: templateId,
      READY: templateId,
      PICKED_UP: templateId,
      // Newer than the others: a settings page that was open during the update does not send them.
      RETURN: templateId.default(""),
      REMINDER: templateId.default(""),
    }),
  })
  .superRefine((v, ctx) => {
    if (!v.accountSid) return;
    // An empty token means "keep the saved token" (checked in PUT below).
    if (v.authToken.length > 0 && v.authToken.length < 8)
      ctx.addIssue({ code: "custom", path: ["authToken"], message: "Please type the Auth Token." });
    if (!v.smsFrom && !v.whatsappFrom)
      ctx.addIssue({
        code: "custom",
        path: ["smsFrom"],
        message: "Please type an SMS number or a WhatsApp number (or both).",
      });
  });

export const PUT = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  const data = await body(req, Schema);
  if (data.accountSid && !canLockSecrets())
    fail(
      400,
      "The server needs SETTINGS_KEY (16 letters or more) to keep the token safe. With Docker, update and start the system again: it makes the key by itself. Without Docker, add it to the .env file, start again, then save.",
    );
  const before = await getTwilioConfig();
  const typedToken = data.authToken !== "";
  // No token typed: keep the saved one. It must belong to the same account (same Account SID).
  if (data.accountSid && !typedToken) {
    if (!before.authToken || before.accountSid !== data.accountSid) fail(400, "Please type the Auth Token.");
    data.authToken = before.authToken;
  }
  await saveTwilioConfig(data);
  // Never write the token in the activity log. Only say if it changed.
  const hide = (c: { on: boolean; accountSid: string; smsFrom: string; whatsappFrom: string; templates: unknown }) => ({
    on: c.on,
    accountSid: c.accountSid,
    smsFrom: c.smsFrom,
    whatsappFrom: c.whatsappFrom,
    templates: c.templates,
  });
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "twilio",
    summary: data.accountSid
      ? `Changed the Twilio keys${typedToken && data.authToken !== before.authToken ? " (new token)" : ""}. Messages: ${data.on ? "on" : "off"}.`
      : `Removed the Twilio keys from Settings (the .env file is used). Messages: ${data.on ? "on" : "off"}.`,
    before: hide(before),
    after: hide(data),
    branchId: null,
  });
  return view();
});
