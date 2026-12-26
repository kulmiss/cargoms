import type { Metadata } from "next";
import { companyName, getSettings } from "./settings";
import { iconUrl } from "./phone-app";

/** For the staff pages and the login page: they can be put on a phone as an app. */
export async function staffMetadata(): Promise<Metadata> {
  const { branding } = await getSettings();
  return {
    manifest: "/staff.webmanifest",
    appleWebApp: { capable: true, title: companyName(branding.name) },
    // The icon of the tab comes from the main layout. A layout below replaces the whole list, so it is here again.
    icons: { icon: branding.logoUrl || "/icon.svg", apple: iconUrl(180, branding) },
  };
}
