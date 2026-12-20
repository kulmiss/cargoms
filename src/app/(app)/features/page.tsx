"use client";
import { useState } from "react";
import useSWR from "swr";
import { Lock, History, Search } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, Modal, PageHeader, Skeleton, Toggle, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as FeaturesGet } from "@/app/api/v1/features/route";
import type { GET as FeaturesHistoryGet } from "@/app/api/v1/features/history/route";
import type { POST as FeaturesPost } from "@/app/api/v1/features/route";

type Feature = ApiData<typeof FeaturesGet>["features"][number];

export default function FeaturesPage() {
  const { user, date } = useApp();
  const { data, mutate } = useSWR<ApiData<typeof FeaturesGet>>("/features", fetcher);
  const [plan, setPlan] = useState<null | {
    key: string;
    name: string;
    enabled: boolean;
    also: { key: string; name: string }[];
  }>(null);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState(false);
  const [q, setQ] = useState("");
  const toast = useToast();

  const ask = async (f: Feature, enabled: boolean) => {
    try {
      // Without "confirm" the answer is the plan: which other features change too.
      const r = await api<Extract<ApiData<typeof FeaturesPost>, { plan: unknown }>>("/features", {
        body: { key: f.key, enabled },
      });
      if (r.plan.also.length === 0) return apply(f.key, f.name, enabled);
      setPlan({ key: f.key, name: f.name, enabled, also: r.plan.also });
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  const apply = async (key: string, name: string, enabled: boolean) => {
    setBusy(true);
    // Change the screen at once, then save.
    mutate((d) => d && { features: d.features.map((x) => (x.key === key ? { ...x, enabled } : x)) }, false);
    try {
      await api("/features", { body: { key, enabled, confirm: true } });
      toast.ok(`${name} is ${enabled ? "ON" : "OFF"}.`);
      setPlan(null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
      mutate();
    }
  };

  if (!user.isSuperAdmin) return <Alert kind="warn">Only the super admin can use this page.</Alert>;
  return (
    <div>
      <PageHeader
        title="Feature Switches"
        sub="Turn features ON or OFF for the whole company. Changes work at once."
        actions={
          <Button variant="secondary" icon={<History className="h-4 w-4" />} onClick={() => setHist(true)}>
            Change history
          </Button>
        }
      />
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          className="input h-10 pl-9"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search features, like SMS or loyalty"
          aria-label="Search features"
        />
      </div>
      {!data ? (
        <Skeleton />
      ) : shown(data.features, q).length === 0 ? (
        <div className="card p-6 text-center text-sm text-slate-500">No feature has these words. Try other words.</div>
      ) : (
        <div className="card divide-y divide-slate-100 dark:divide-slate-800">
          {shown(data.features, q).map((f) => (
            <div key={f.key} className="flex items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  {f.name}
                  {f.core && (
                    <Badge color="blue">
                      <Lock className="h-3 w-3" /> Always ON
                    </Badge>
                  )}
                </div>
                <div className="text-sm text-slate-500">{f.description}</div>
                {!!f.needs?.length && (
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Needs: {f.needs.map((n: string) => data.features.find((x) => x.key === n)?.name).join(", ")}
                  </div>
                )}
              </div>
              <Toggle checked={f.enabled} disabled={f.core || busy} onChange={(v) => ask(f, v)} label={f.name} />
            </div>
          ))}
        </div>
      )}
      <Modal
        open={!!plan}
        onClose={() => setPlan(null)}
        title={plan ? `Turn ${plan.enabled ? "ON" : "OFF"} ${plan.name}?` : ""}
        footer={
          plan && (
            <>
              <Button variant="secondary" onClick={() => setPlan(null)}>
                No, go back
              </Button>
              <Button
                loading={busy}
                variant={plan.enabled ? "primary" : "danger"}
                onClick={() => apply(plan.key, plan.name, plan.enabled)}
              >
                Yes, turn {plan.enabled ? "ON" : "OFF"} all
              </Button>
            </>
          )
        }
      >
        {plan && (
          <div className="space-y-3 text-sm">
            <p>
              {plan.enabled
                ? `${plan.name} needs these features. They will be turned ON too:`
                : `These features need ${plan.name}. They will be turned OFF too:`}
            </p>
            <ul className="list-inside list-disc">
              {plan.also.map((a) => (
                <li key={a.key}>{a.name}</li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
      {hist && (
        <HistoryModal
          onClose={() => setHist(false)}
          date={date}
          names={Object.fromEntries((data?.features ?? []).map((f) => [f.key, f.name]))}
        />
      )}
    </div>
  );
}

/** Features that have every typed word in their name or text (big or small letters do not matter). */
function shown(features: Feature[], q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return features;
  return features.filter((f) => {
    const text = `${f.name} ${f.description ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

function HistoryModal({
  onClose,
  date,
  names,
}: {
  onClose: () => void;
  date: (d: string, t?: boolean) => string;
  names: Record<string, string>;
}) {
  const { data } = useSWR<ApiData<typeof FeaturesHistoryGet>>("/features/history", fetcher);
  return (
    <Modal open onClose={onClose} title="Change history" wide>
      {!data ? (
        <Skeleton />
      ) : data.history.length === 0 ? (
        <p className="text-sm text-slate-500">No changes yet.</p>
      ) : (
        <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {data.history.map((h) => (
            <div key={h.id} className="flex items-center gap-3 py-2">
              <Badge color={h.enabled ? "green" : "red"}>{h.enabled ? "ON" : "OFF"}</Badge>
              <span className="font-medium">{names[h.key] ?? h.key}</span>
              <span className="text-slate-500">by {h.userName}</span>
              {h.note && <span className="truncate text-xs text-slate-500 dark:text-slate-400">{h.note}</span>}
              <span className="ml-auto whitespace-nowrap text-xs text-slate-500">{date(h.at, true)}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
