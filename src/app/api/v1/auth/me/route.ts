import { route } from "@/lib/api";
import { getFeatures } from "@/lib/features";
import { getSettings } from "@/lib/settings";

export const GET = route({ appOff: true }, async ({ user }) => {
  const [features, settings] = await Promise.all([getFeatures(), getSettings()]);
  return {
    user,
    features,
    branding: settings.branding,
    calendar: settings.calendar,
    idleLogoutMinutes: settings.idleLogoutMinutes,
    demo: process.env.DEMO_MODE === "true",
  };
});
