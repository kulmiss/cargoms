import { route, body } from "@/lib/api";
import { websiteSchema } from "@/modules/website/rules";
import { getWebsite, onlySuperAdmin, saveDraft } from "@/modules/website/service";

// The "Landing page" screen: read and save the draft. Customers see it only after "Publish".
export const GET = route({ perm: "settings.manage" }, async ({ user }) => {
  onlySuperAdmin(user);
  return getWebsite();
});

export const PUT = route({ perm: "settings.manage" }, async ({ req, user }) => {
  onlySuperAdmin(user);
  return saveDraft(await body(req, websiteSchema));
});
