import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import LoginForm from "./form";

export const metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; idle?: string }>;
}) {
  if (await getCurrentUser()) redirect("/");
  const sp = await searchParams;
  const empty = (await db.user.count()) === 0;
  return (
    <LoginForm
      next={[sp.next].flat()[0]}
      idle={!!sp.idle}
      demo={process.env.DEMO_MODE === "true"}
      empty={empty}
      canReset={await isOn("reset_sms")}
    />
  );
}
