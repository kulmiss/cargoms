import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { isOn } from "@/lib/features";
import HomeView from "@/modules/dashboard/home-view";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Drivers only have trips. When "Drivers" is turned off, they stay on Home and see what they can open.
  if (
    (await isOn("drivers")) &&
    !user.isSuperAdmin &&
    user.permissions.includes("trips.drive") &&
    !user.permissions.includes("shipments.view")
  )
    redirect("/trips");
  return <HomeView />;
}
