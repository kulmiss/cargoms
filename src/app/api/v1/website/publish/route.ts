import { route } from "@/lib/api";
import { onlySuperAdmin, publish } from "@/modules/website/service";

// The draft becomes the real website.
export const POST = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  return publish(user);
});
