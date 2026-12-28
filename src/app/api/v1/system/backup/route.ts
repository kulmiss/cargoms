import { z } from "zod";
import { body, route } from "@/lib/api";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import { zipPassword } from "@/modules/system/rules";
import { deleteBackup, makeBackup, notOnDemo } from "@/modules/system/service";

const Schema = z.object({ zipPassword, photos: z.boolean() });

// Make one zip file with everything. The backup box does the work.
export const POST = route({ perm: ONLY_SUPER_ADMIN }, async ({ req, user }) => {
  notOnDemo();
  const { zipPassword, photos } = await body(req, Schema);
  await makeBackup(user, zipPassword, photos);
});

export const DELETE = route({ perm: ONLY_SUPER_ADMIN }, async ({ user }) => deleteBackup(user));
