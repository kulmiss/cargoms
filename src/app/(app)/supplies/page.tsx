"use client";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import useSWR from "swr";
import { Send, HandHelping } from "lucide-react";
import { fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Button, Field, PageHeader, Select, Tabs } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { Line } from "@/modules/supplies/ui/shared";
import { Counts } from "@/modules/supplies/ui/counts";
import { Asks, AskModal } from "@/modules/supplies/ui/asks";
import { GiveModal } from "@/modules/supplies/ui/give";
import { History } from "@/modules/supplies/ui/history";
import { SupplyList } from "@/modules/supplies/ui/list";

type Tab = "counts" | "asks" | "history" | "list";

export default function SuppliesPage() {
  const { user, can } = useApp();
  // People who see all branches pick one branch, or "" = all branches.
  const [pickedBranch, setBranchId] = useAddress("branchId", "");
  const branchId = user.allBranches ? pickedBranch : (user.branchId ?? "");
  const [give, setGive] = useState<null | { branchId?: string; askId?: string; lines?: Line[] }>(null);
  const [ask, setAsk] = useState(false);
  const tabs: { key: Tab; label: string }[] = [
    { key: "counts", label: "How many we have" },
    ...(can("supplies.ask") || can("supplies.send") ? [{ key: "asks" as Tab, label: "Asks" }] : []),
    { key: "history", label: "History" },
    ...(can("supplies.items") ? [{ key: "list" as Tab, label: "Supply list" }] : []),
  ];
  const [tab, setTab] = useAddress<Tab>(
    "tab",
    "counts",
    tabs.map((t) => t.key),
  );
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  return (
    <div>
      <PageHeader
        title="Branch supplies"
        sub="Bags, tape and other things each branch needs. They are sent to each branch. Bags go down by themselves with each shipment. Tape and pens go down when you press Use."
        actions={
          <div className="flex flex-wrap gap-2">
            {can("supplies.send") && (
              <Button icon={<Send className="h-4 w-4" />} onClick={() => setGive({ branchId: branchId || undefined })}>
                Send supplies to a branch
              </Button>
            )}
            {can("supplies.ask") && !!user.branchId && (
              <Button variant="secondary" icon={<HandHelping className="h-4 w-4" />} onClick={() => setAsk(true)}>
                Ask for supplies
              </Button>
            )}
          </div>
        }
      />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {user.allBranches && tab !== "list" && (
        <div className="mb-3 max-w-xs">
          <Field label="Branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {(br?.branches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}, {b.city.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      {tab === "counts" && <Counts branchId={branchId} onPick={setBranchId} />}
      {tab === "asks" && (
        <Asks branchId={branchId} onGive={(a) => setGive({ branchId: a.branchId, askId: a.id, lines: a.lines })} />
      )}
      {tab === "history" && <History branchId={branchId} />}
      {tab === "list" && <SupplyList />}
      {give && <GiveModal start={give} onClose={() => setGive(null)} />}
      {ask && <AskModal onClose={() => setAsk(false)} />}
    </div>
  );
}

// ---------- How many we have ----------
