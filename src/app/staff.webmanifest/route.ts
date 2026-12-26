import type { MetadataRoute } from "next";
import { companyName, getSettings } from "@/lib/settings";
import { iconUrl } from "@/lib/phone-app";

export const dynamic = "force-dynamic";

// Tells a phone how to keep the staff pages as an app: name, picture, full screen.
// Only the staff pages and the login page name this file (see their layout). Customers are not asked to install anything.
export async function GET() {
  const { branding } = await getSettings();
  const name = companyName(branding.name);
  const icon = (size: number, purpose: "any" | "maskable") => ({
    src: iconUrl(size, branding),
    sizes: `${size}x${size}`,
    type: "image/png",
    purpose,
  });
  const app: MetadataRoute.Manifest = {
    id: "/login",
    name,
    short_name: name,
    start_url: "/login", // who is logged in goes on to Home
    scope: "/",
    display: "standalone",
    background_color: "#111827",
    theme_color: "#111827",
    icons: [icon(192, "any"), icon(512, "any"), icon(512, "maskable")],
  };
  return Response.json(app, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" } });
}
