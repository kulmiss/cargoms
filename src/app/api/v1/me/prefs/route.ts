import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { forgetSessions } from "@/lib/auth";

// Small personal choices: last city/branch picked, menu style, theme.
// Size limits, so nobody can fill the database with one account.
const Schema = z.record(z.string().max(80), z.union([z.string().max(4000), z.number(), z.boolean(), z.null()]));

export const PATCH = route({}, async ({ req, user }) => {
  const patch = await body(req, Schema);
  const prefs = { ...user.prefs, ...patch };
  if (Object.keys(prefs).length > 100) fail(400, "Too many saved choices.");
  await db.user.update({ where: { id: user.id }, data: { prefs: prefs as never } });
  forgetSessions(user.id);
  return { prefs };
});
