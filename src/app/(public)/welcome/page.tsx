import { getSettings } from "@/lib/settings";
import { publicData } from "../data";
import { Home } from "./home";

// The public landing page. People who are not logged in see it at "/".
export async function generateMetadata() {
  const s = await getSettings();
  return { title: { absolute: `${s.branding.name}: send and track your items` }, description: s.branding.slogan };
}

export default async function Landing() {
  return <Home data={await publicData()} />;
}
