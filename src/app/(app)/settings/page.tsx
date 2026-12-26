"use client";
import { useAddress } from "@/lib/address";
import useSWR from "swr";
import { fetcher } from "@/lib/client";
import { PageHeader, Skeleton, Tabs } from "@/components/ui";
import { useApp } from "@/components/app-context";
import { useLeaveGuard } from "@/components/leave-guard";
import type { ApiData } from "@/lib/api-types";
import type { GET as SettingsGet } from "@/app/api/v1/settings/route";
import { Branding } from "@/modules/settings/ui/branding";
import { Rules } from "@/modules/settings/ui/rules";
import { Loyalty } from "@/modules/settings/ui/loyalty";
import { Texts } from "@/modules/settings/ui/texts";
import { PaymentTypes } from "@/modules/settings/ui/payments";
import { LoginSafety } from "@/modules/settings/ui/login";
import { TwilioKeys } from "@/modules/settings/ui/twilio";
import { TelegramBot } from "@/modules/settings/ui/telegram";

type Tab = "branding" | "rules" | "loyalty" | "messages" | "payments" | "login" | "twilio" | "telegram";

export default function SettingsPage() {
  const { data, mutate } = useSWR<ApiData<typeof SettingsGet>>("/settings", fetcher);
  const { user } = useApp();
  const [tab, setTab] = useAddress<Tab>("tab", "branding", [
    "branding",
    "rules",
    "loyalty",
    "messages",
    "payments",
    "login",
    ...(user.isSuperAdmin ? (["twilio", "telegram"] as const) : []),
  ]);
  const guard = useLeaveGuard("Your changes are not saved.");
  const onSaved = () => {
    guard.saved();
    void mutate();
  };
  return (
    <div>
      {guard.dialog}
      <PageHeader title="Settings" sub="Company look, rules and message texts." />
      <Tabs
        tabs={[
          { key: "branding", label: "Branding" },
          { key: "rules", label: "Rules" },
          { key: "loyalty", label: "Loyalty" },
          { key: "messages", label: "Message texts" },
          { key: "payments", label: "Payment types" },
          { key: "login", label: "Login safety" },
          ...(user.isSuperAdmin
            ? [
                { key: "twilio" as Tab, label: "Messages (Twilio)" },
                { key: "telegram" as Tab, label: "Telegram" },
              ]
            : []),
        ]}
        value={tab}
        onChange={(t) => guard.check(() => setTab(t))}
      />
      {!data ? (
        <Skeleton />
      ) : (
        <div {...guard.watch}>
          {tab === "branding" && <Branding s={data.settings} onSaved={onSaved} />}
          {tab === "rules" && <Rules s={data.settings} info={data} onSaved={onSaved} />}
          {tab === "loyalty" && <Loyalty s={data.settings} onSaved={onSaved} />}
          {tab === "messages" && <Texts s={data.settings} defaults={data.defaults} onSaved={onSaved} />}
          {tab === "payments" && (
            <div data-now>
              <PaymentTypes />
            </div>
          )}
          {tab === "login" && <LoginSafety s={data.settings} onSaved={onSaved} />}
          {tab === "twilio" && user.isSuperAdmin && <TwilioKeys onSaved={guard.saved} />}
          {tab === "telegram" && user.isSuperAdmin && <TelegramBot onSaved={onSaved} />}
        </div>
      )}
    </div>
  );
}
