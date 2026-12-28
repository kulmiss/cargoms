import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import type { CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { emailAddressChanged } from "@/modules/email/alerts";
import { emailReady } from "@/modules/email/config";
import { EMAIL_KINDS, kindsFor, type EmailKind } from "@/modules/email/kinds";
import { emailAddress, notOnDemo } from "@/modules/email/rules";

// "My emails": the own email address, and which emails this person wants.

async function view(user: CurrentUser) {
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { email: true, emailOff: true } });
  const kinds = [];
  for (const k of kindsFor(user))
    if (!k.feature || (await isOn(k.feature)))
      kinds.push({
        key: k.key,
        label: k.label,
        text: k.text,
        always: !!k.always,
        on: !!k.always || !u.emailOff.includes(k.key),
      });
  return { email: u.email ?? "", kinds, ready: await emailReady() };
}

export const GET = route({}, ({ user }) => view(user));

const Schema = z.object({
  email: emailAddress,
  off: z.array(z.enum(EMAIL_KINDS.map((k) => k.key) as [EmailKind, ...EmailKind[]])).max(EMAIL_KINDS.length),
});

export const PUT = route({}, async ({ req, user }) => {
  notOnDemo();
  const data = await body(req, Schema);
  const mine = kindsFor(user);
  if (!mine.length) fail(403, "There are no emails for your role.");
  const before = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { email: true, emailOff: true },
  });
  // A choice for an email that this role does not get now stays as it was.
  const emailOff = [
    ...before.emailOff.filter((k) => !mine.some((m) => m.key === k)),
    ...mine.filter((m) => !m.always && data.off.includes(m.key)).map((m) => m.key),
  ];
  const after = { email: data.email || null, emailOff };
  await db.user.update({ where: { id: user.id }, data: after });
  emailAddressChanged(user.id, before.email);
  await logActivity({
    user,
    action: "user.email",
    entity: "user",
    entityId: user.id,
    summary: "Changed the own email address or email choices",
    before,
    after,
  });
  return view(user);
});
