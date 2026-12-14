import { route } from "@/lib/api";
import { getSettings } from "@/lib/settings";

// Branding for the login page and the public pages.
export const GET = route({ public: true }, async () => {
  const s = await getSettings();
  return { branding: s.branding, demo: process.env.DEMO_MODE === "true" };
});
