// Login step 2 (owner and super admin): the 6-digit code from the authenticator app, or a backup code.
import { z } from "zod";
import { route, body, fail, clientIp } from "@/lib/api";
import { db } from "@/lib/db";
import { PLACE_MINUTES, ipBlocked } from "@/lib/login-guard";
import { countWrong, finishLogin, knownPlace, readTicket, useAppCode, useBackupCode } from "@/modules/auth/two-step";

const Schema = z.object({
  ticket: z.string().min(1).max(200),
  code: z.string().min(1, "Please type the code.").max(30),
  app: z.literal("driver").optional(), // the login comes from the driver app
});

export const POST = route({ public: true }, async ({ req }) => {
  const { ticket, code, app } = await body(req, Schema);
  const ip = clientIp(req);
  const t = await readTicket(ticket);
  const u = t.user;
  if (ipBlocked(ip) && !(await knownPlace(u.id, ip)))
    fail(429, `Too many wrong tries from this place. Please wait ${PLACE_MINUTES} minutes and try again.`);
  if (!u.totpOnAt) fail(409, "Please set up the authenticator app first.");
  const byApp = await useAppCode(u, code);
  const byBackup = !byApp && (await useBackupCode(u, code));
  if (!byApp && !byBackup) await countWrong(u, ip, "code");
  await db.loginTicket
    .delete({ where: { id: t.id } })
    .catch(() => fail(401, "This login took too long. Please type your password again."));
  const token = await finishLogin(
    u,
    req,
    ip,
    byApp ? "Logged in (password + app code)" : "Logged in (password + backup code)",
    !!app,
  );
  const backupLeft = byBackup ? u.backupCodes.length - 1 : undefined;
  return { ok: true, token, backupLeft };
});
