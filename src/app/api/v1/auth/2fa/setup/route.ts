// First login of an owner or super admin: make the secret and the QR code for the authenticator app.
import { z } from "zod";
import QRCode from "qrcode";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { getSettings, companyName } from "@/lib/settings";
import { newTotpSecret, otpauthUrl } from "@/lib/totp";
import { readTicket } from "@/modules/auth/two-step";

export const POST = route({ public: true }, async ({ req }) => {
  const { ticket } = await body(req, z.object({ ticket: z.string().min(1).max(200) }));
  const t = await readTicket(ticket);
  if (t.user.totpOnAt)
    fail(409, "The authenticator app is already set up. If the phone is lost, ask the super admin to reset it.");
  const secret = newTotpSecret();
  await db.user.update({ where: { id: t.user.id }, data: { totpSecret: secret } });
  const s = await getSettings();
  const qr = await QRCode.toDataURL(otpauthUrl(secret, t.user.phone, companyName(s.branding.name)), {
    margin: 1,
    width: 220,
  });
  return { secret, qr };
});
