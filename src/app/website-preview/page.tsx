import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDraft } from "@/modules/website/service";
import { previewData } from "../(public)/data";
import { SiteFrame } from "../(public)/site-frame";
import { Home } from "../(public)/welcome/home";
import { PreviewLink } from "./preview-link";

// The Home page with the changes that are not published yet. The "Landing page" screen shows it in a small window.
export const dynamic = "force-dynamic";
export const metadata = { title: "Preview", robots: { index: false } };

export default async function WebsitePreview() {
  const user = await getCurrentUser();
  if (!user?.isSuperAdmin) redirect("/");
  const data = await previewData(await getDraft());
  return (
    <SiteFrame data={data}>
      <PreviewLink />
      <Home data={data} />
    </SiteFrame>
  );
}
