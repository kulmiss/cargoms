import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { usesEarlyAnswers } from "@/lib/device";
import { getFeatures } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { staffMetadata } from "@/lib/staff-metadata";
import { typedEarlyScript } from "@/lib/typed-early";
import { decorationNow } from "@/lib/decorations";
import { AppShell } from "@/components/shell";
import { BarDecoration, Greeting, SmallDecoration } from "@/components/decoration";

export const dynamic = "force-dynamic";
export const generateMetadata = staffMetadata;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [features, s] = await Promise.all([getFeatures(), getSettings()]);
  const event = decorationNow(s.decoration);
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: typedEarlyScript }} />
      <AppShell
        early={usesEarlyAnswers((await headers()).get("user-agent") ?? "")}
        value={{
          user,
          features,
          branding: s.branding,
          calendar: s.calendar,
          idleLogoutMinutes: s.idleLogoutMinutes,
          demo: process.env.DEMO_MODE === "true",
          decoration: event && {
            greeting: <Greeting>{event.greeting}</Greeting>,
            // Only shown when there is really room for it, so it never covers a button or a long name.
            bar: (
              <div className="@container pointer-events-none min-w-0 flex-1 self-start overflow-hidden">
                <BarDecoration event={event.key} className="mx-auto hidden @min-[280px]:block" />
                <SmallDecoration event={event.key} className="hidden @min-[28px]:block @min-[280px]:hidden" />
              </div>
            ),
          },
        }}
      >
        {children}
      </AppShell>
    </>
  );
}
