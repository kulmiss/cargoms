import { cache } from "react";
import { db } from "@/lib/db";
import { getFeatures } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { siteTexts, type WebsiteSettings } from "@/lib/website";

// Everything the public pages need: settings, what is switched on, and the open branches by city.
export const publicData = cache(async () => load());
/** The same, but with a website that is not published yet. Only for the preview of the super admin. */
export const previewData = (website: WebsiteSettings) => load(website);

async function load(website?: WebsiteSettings) {
  const [settings, on, branches] = await Promise.all([
    getSettings().then((s) => (website ? { ...s, website } : s)),
    getFeatures(),
    db.branch.findMany({
      where: { active: true, city: { active: true, country: { active: true } } },
      orderBy: [{ city: { name: "asc" } }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        lat: true,
        lng: true,
        city: { select: { name: true, code: true, country: { select: { name: true } } } },
      },
    }),
  ]);
  const cities = new Map<string, { code: string; name: string; country: string; count: number }>();
  for (const b of branches) {
    const c = b.city;
    const city = cities.get(c.code) ?? { code: c.code, name: c.name, country: c.country.name, count: 0 };
    city.count++;
    cities.set(c.code, city);
  }
  return {
    settings,
    /** t("top.title") = the text; also the questions and the words of customers. */
    ...siteTexts(settings.website, {
      company: settings.branding.name,
      days: settings.notPickedUpDays ? String(settings.notPickedUpDays) : "",
      kg: String(settings.maxWeightKg),
    }),
    name: settings.branding.name,
    track: on.tracking,
    list: on.public_branches,
    messages: on.messages,
    branches,
    cities: [...cities.values()],
    countries: [...new Set(branches.map((b) => b.city.country.name))].sort(),
  };
}
export type PublicData = Awaited<ReturnType<typeof publicData>>;
export type PublicBranch = PublicData["branches"][number];

/** The item in the examples on Home and "How it works". It uses two real branches in two cities, if there are any. */
export function exampleItem(branches: PublicBranch[]) {
  const from = branches[0];
  const to = branches.find((b) => b.city.code !== from?.city.code);
  if (!from || !to)
    return {
      code: "ADD-48213",
      from: { code: "ADD", city: "Addis Ababa" },
      to: { code: "DIR", city: "Dire Dawa", branch: "Dire Dawa Center", address: "" },
    };
  return {
    code: `${from.city.code}-48213`,
    from: { code: from.city.code, city: from.city.name },
    to: { code: to.city.code, city: to.city.name, branch: to.name, address: to.address },
  };
}
