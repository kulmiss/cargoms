import { z } from "zod";
import { route, body } from "@/lib/api";
import { db } from "@/lib/db";
import { forgetSessions } from "@/lib/auth";

// Small personal choices: last city/branch picked, menu style, theme.
const Schema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]));

export const PATCH = route({}, async ({ req, user }) => {
  const patch = await body(req, Schema);
  const prefs = { ...user.prefs, ...patch };
  await db.user.update({ where: { id: user.id }, data: { prefs: prefs as never } });
  forgetSessions(user.id);
  return { prefs };
});
