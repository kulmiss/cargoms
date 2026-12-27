import { publicData } from "./data";
import { SiteFrame } from "./site-frame";

export const dynamic = "force-dynamic";

// Public pages (no login): landing page, tracking, branches and help. The name and logo come from Settings, the colors
// and texts from the "Landing page" screen. These pages are always light, whatever the phone or app theme is.
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  return <SiteFrame data={await publicData()}>{children}</SiteFrame>;
}
