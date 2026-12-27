import { z } from "zod";
import { route, body } from "@/lib/api";
import { goBack, onlySuperAdmin } from "@/modules/website/service";

const Schema = z.object({ to: z.enum(["last", "live", "first"]) });

// Go back to the last version, throw away the changes, or start again with the first design.
export const POST = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  return goBack(user, (await body(req, Schema)).to);
});
