import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import LoginForm from "./form";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; idle?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const sp = await searchParams;
  return <LoginForm next={sp.next} idle={!!sp.idle} demo={process.env.DEMO_MODE === "true"} />;
}
