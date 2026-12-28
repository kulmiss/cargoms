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
import { Decorations } from "@/modules/settings/ui/decorations";
import { TwilioKeys } from "@/modules/settings/ui/twilio";
import { TelegramBot } from "@/modules/settings/ui/telegram";
import { EmailAccount } from "@/modules/settings/ui/email";
import { PhoneAlerts } from "@/modules/settings/ui/phone-alerts";
import { ItemTags } from "@/modules/settings/ui/item-tags";
import { Tax } from "@/modules/settings/ui/tax";

type Tab =
  | "branding"
  | "rules"
  | "loyalty"
  | "tax"
  | "tags"
  | "messages"
  | "payments"
  | "login"
  | "decorations"
  | "twilio"
  | "telegram"
  | "email"
  | "phones";

export default function SettingsPage() {
  const { user, can } = useApp();
  // A role can have only the TIN and VAT right. Then the page shows only that tab.
  const all = can("settings.manage");
  const { data, mutate } = useSWR<ApiData<typeof SettingsGet>>(all ? "/settings" : null, fetcher);
  const tabs: { key: Tab; label: string }[] = [
    ...(all
      ? ([
          { key: "branding", label: "Branding" },
          { key: "rules", label: "Rules" },
          { key: "loyalty", label: "Loyalty" },
        ] as const)
      : []),
    ...(can("tax.manage") ? ([{ key: "tax", label: "TIN and VAT" }] as const) : []),
    ...(all
      ? ([
          { key: "messages", label: "Message texts" },
          { key: "payments", label: "Payment types" },
          { key: "login", label: "Login safety" },
        ] as const)
      : []),
    ...(user.isSuperAdmin
      ? ([
          { key: "tags", label: "Item tags" },
          { key: "decorations", label: "Decorations" },
          { key: "twilio", label: "Messages (Twilio)" },
          { key: "telegram", label: "Telegram" },
          { key: "email", label: "Email" },
          { key: "phones", label: "Driver phone alerts" },
        ] as const)
      : []),
  ];
  const [tab, setTab] = useAddress<Tab>(
    "tab",
    all ? "branding" : "tax",
    tabs.map((t) => t.key),
  );
  const guard = useLeaveGuard("Your changes are not saved.");
  const onSaved = () => {
    guard.saved();
    void mutate();
  };
  return (
    <div>
      {guard.dialog}
      <PageHeader title="Settings" sub={all ? "Company look, rules and message texts." : "Tax numbers and VAT."} />
      <Tabs tabs={tabs} value={tab} onChange={(t) => guard.check(() => setTab(t))} />
      {tab === "tax" ? (
        <div {...guard.watch}>
          <Tax onSaved={onSaved} />
        </div>
      ) : !data ? (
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
          {tab === "tags" && user.isSuperAdmin && (
            <div data-now>
              <ItemTags />
            </div>
          )}
          {tab === "login" && <LoginSafety s={data.settings} onSaved={onSaved} />}
          {tab === "decorations" && user.isSuperAdmin && <Decorations s={data.settings} onSaved={onSaved} />}
          {tab === "twilio" && user.isSuperAdmin && <TwilioKeys onSaved={guard.saved} />}
          {tab === "telegram" && user.isSuperAdmin && <TelegramBot onSaved={onSaved} />}
          {tab === "email" && user.isSuperAdmin && <EmailAccount onSaved={onSaved} />}
          {tab === "phones" && user.isSuperAdmin && <PhoneAlerts onSaved={guard.saved} />}
        </div>
      )}
    </div>
  );
}
