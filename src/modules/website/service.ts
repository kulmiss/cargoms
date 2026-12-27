import { isDeepStrictEqual } from "node:util";
import type { CurrentUser } from "@/lib/auth";
import { fail } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { settingName } from "@/lib/activity-names";
import { db } from "@/lib/db";
import { getSettings, saveSetting } from "@/lib/settings";
import { DEFAULT_WEBSITE, partName, partOrder, type WebsiteSettings } from "@/lib/website";

// The super admin works on a draft (a copy that customers do not see). "Publish" makes the draft the real website.
// The draft has its own row in the table Setting. "_" = not a normal setting, so it is not in the answer of /settings.
const DRAFT = "_websiteDraft";
/** What customers saw before the last change. For "Go back to the last version". */
const BEFORE = "_websiteBefore";

export function onlySuperAdmin(user: { isSuperAdmin: boolean }) {
  if (!user.isSuperAdmin) fail(403, "Only the super admin can change the landing page.");
}

async function read(key: string): Promise<WebsiteSettings | null> {
  const row = await db.setting.findUnique({ where: { key } });
  // A part that came with an update is not in an older row.
  return row && { ...DEFAULT_WEBSITE, ...(row.value as Partial<WebsiteSettings>) };
}
const write = (key: string, value: WebsiteSettings) =>
  db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });

/** The draft. Nothing changed yet = the same as the real website. */
export const getDraft = async () => (await read(DRAFT)) ?? (await getSettings()).website;

export async function getWebsite() {
  const [draft, { website: live }, before] = await Promise.all([getDraft(), getSettings(), read(BEFORE)]);
  return {
    draft,
    changed: !isDeepStrictEqual(draft, live),
    /** There is an older version to go back to. */
    canGoBack: !!before && !isDeepStrictEqual(before, live),
  };
}

export async function saveDraft(value: WebsiteSettings) {
  await write(DRAFT, value);
  return getWebsite();
}

/** Customers see this website from now on. The one before it is kept. */
async function goLive(user: CurrentUser, site: WebsiteSettings) {
  const { website: live } = await getSettings();
  await write(BEFORE, live);
  await saveSetting("website", site);
  await logActivity({
    user,
    action: "settings.update",
    entity: "setting",
    entityId: "website",
    summary: `Changed setting: ${settingName("website")}`,
    before: forLog(live),
    after: forLog(site),
    branchId: null,
  });
}

/** For the Activity Log: the names of the parts, not their short keys. */
const forLog = (site: WebsiteSettings) => ({
  ...site,
  order: partOrder(site).map((p) => partName(p, site.own)),
  hidden: site.hidden.map((p) => partName(p, site.own)),
});

export async function publish(user: CurrentUser) {
  const [draft, { changed }] = await Promise.all([getDraft(), getWebsite()]);
  if (!changed) fail(400, "There is nothing new to publish.");
  await goLive(user, draft);
  return getWebsite();
}

/**
 * last = customers see the version before this one, at once. Again = back to the newer one.
 * live = throw away the changes that are not published. first = the draft gets the first design.
 */
export async function goBack(user: CurrentUser, to: "last" | "live" | "first") {
  if (to === "first") return saveDraft(DEFAULT_WEBSITE);
  if (to === "live") return saveDraft((await getSettings()).website);
  const before = await read(BEFORE);
  if (!before) return fail(400, "There is no older version yet.");
  await goLive(user, before);
  return saveDraft(before);
}
