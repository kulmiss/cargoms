import { isDeepStrictEqual } from "node:util";
import type { CurrentUser } from "@/lib/auth";
import { fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { settingName } from "@/lib/activity-names";
import { db } from "@/lib/db";
import { getSettings, saveSetting } from "@/lib/settings";
import { DEFAULT_WEBSITE, type WebsiteSettings } from "@/lib/website";

// The super admin works on a draft (a copy that customers do not see). "Publish" makes the draft the real website.
// The draft has its own row in the table Setting. "_" = not a normal setting, so it is not in the answer of /settings.
const DRAFT = "_websiteDraft";

export function onlySuperAdmin(user: { isSuperAdmin: boolean }) {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can change the landing page.");
}

/** The draft. Nothing changed yet = the same as the real website. */
export async function getDraft(): Promise<WebsiteSettings> {
  const row = await db.setting.findUnique({ where: { key: DRAFT } });
  if (!row) return (await getSettings()).website;
  return { ...DEFAULT_WEBSITE, ...(row.value as Partial<WebsiteSettings>) };
}

export async function getWebsite() {
  const [draft, { website: live }] = await Promise.all([getDraft(), getSettings()]);
  return { draft, changed: !isDeepStrictEqual(draft, live) };
}

export async function saveDraft(value: WebsiteSettings) {
  await db.setting.upsert({ where: { key: DRAFT }, create: { key: DRAFT, value }, update: { value } });
  return getWebsite();
}

export async function publish(user: CurrentUser) {
  const [draft, { website: live }] = await Promise.all([getDraft(), getSettings()]);
  if (isDeepStrictEqual(draft, live)) fail(400, "There is nothing new to publish.");
  await saveSetting("website", draft);
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "website",
    summary: `Changed setting: ${settingName("website")}`,
    before: live,
    after: draft,
    branchId: null,
  });
  return getWebsite();
}
