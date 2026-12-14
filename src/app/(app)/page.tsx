import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import HomeView from "@/modules/dashboard/home-view";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <HomeView />;
}
