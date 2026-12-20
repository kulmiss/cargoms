// The person scanned the QR code and typed the first code: turn the two-step login on.
import { z } from "zod";
import { route, body, fail, clientIp } from "@/lib/api";
import { db } from "@/lib/db";
import { totpStepFor } from "@/lib/totp";
import { finishLogin, newBackupCodes, readTicket } from "@/modules/auth/two-step";

const Schema = z.object({
  ticket: z.string().min(1).max(200),
  code: z.string().min(1, "Please type the code.").max(30),
});

export const POST = route({ public: true }, async ({ req }) => {
  const { ticket, code } = await body(req, Schema);
  const t = await readTicket(ticket);
  const u = t.user;
  if (u.totpOnAt) fail(409, "The authenticator app is already set up.");
  if (!u.totpSecret) fail(400, "Please start the setup first.");
  const step = totpStepFor(u.totpSecret!, code);
  if (step === null)
    fail(401, "Wrong code. Check that the phone time is right, and type the code that the app shows now.");
  const { codes, hashes } = newBackupCodes();
  const r = await db.user.updateMany({
    where: { id: u.id, totpOnAt: null, totpSecret: u.totpSecret },
    data: { totpOnAt: new Date(), totpLastStep: step!, backupCodes: hashes },
  });
  if (r.count !== 1) fail(409, "The authenticator app is already set up.");
  await db.loginTicket.delete({ where: { id: t.id } }).catch(() => null);
  const token = await finishLogin(u, req, clientIp(req), "Set up the authenticator app and logged in");
  return { ok: true, token, backupCodes: codes };
});
