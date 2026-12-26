"use client";
// Supplies, tab History: every change of a count.
import useSWR from "swr";
import { Boxes } from "lucide-react";
import { fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Badge, Empty, clsx, type BadgeColor } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as SuppliesMovesGet } from "@/app/api/v1/supplies/moves/route";

const MOVE: Record<string, { label: string; color: BadgeColor }> = {
  GOT: { label: "Received", color: "green" },
  USED: { label: "Used for shipment", color: "blue" },
  USED_HAND: { label: "Used", color: "amber" },
  TAKEN_OUT: { label: "Taken out", color: "amber" },
  COUNTED: { label: "Counted again", color: "purple" },
};

export function History({ branchId }: { branchId: string }) {
  const { date, when } = useApp();
  const { data } = useSWR<ApiData<typeof SuppliesMovesGet>>(
    `/supplies/moves${branchId ? `?branchId=${branchId}` : ""}`,
    fetcher,
  );
  return (
    <DataTable
      id="supplies-history"
      rows={data?.moves}
      search={{ placeholder: "Supply, branch, person or code" }}
      empty={<Empty icon={<Boxes className="h-8 w-8" />} title="No changes yet" />}
      short={(r) => ({
        right: (
          <span className={r.qty < 0 ? "text-red-600" : "text-emerald-600"}>{r.qty > 0 ? `+${r.qty}` : r.qty}</span>
        ),
        line: [MOVE[r.kind]?.label ?? r.kind, r.shipmentCode ?? r.reason].filter(Boolean).join(" · "),
        note: `Count after: ${r.countAfter}`,
        below: (
          <div className="text-xs text-slate-500">
            {r.branchName} · {r.userName}
          </div>
        ),
      })}
      columns={[
        {
          key: "when",
          label: "When",
          mobile: "sub",
          sort: (r) => r.at,
          render: (r) => (
            <span className="whitespace-nowrap" title={date(r.at, true)}>
              {when(r.at)}
            </span>
          ),
        },
        {
          key: "item",
          label: "Supply",
          mobile: "title",
          canHide: false,
          sort: (r) => r.item.name,
          text: (r) => `${r.item.name} ${r.branchName} ${r.userName} ${r.reason} ${r.shipmentCode ?? ""}`,
          render: (r) => <span className="font-semibold">{r.item.name}</span>,
        },
        { key: "branch", label: "Branch", sort: (r) => r.branchName, render: (r) => r.branchName },
        {
          key: "kind",
          label: "What happened",
          render: (r) => <Badge color={MOVE[r.kind]?.color}>{MOVE[r.kind]?.label ?? r.kind}</Badge>,
        },
        {
          key: "qty",
          label: "Change",
          sort: (r) => r.qty,
          render: (r) => (
            <span className={clsx("font-semibold", r.qty < 0 ? "text-red-600" : "text-emerald-600")}>
              {r.qty > 0 ? `+${r.qty}` : r.qty}
            </span>
          ),
        },
        { key: "after", label: "Count after", render: (r) => r.countAfter },
        {
          key: "why",
          label: "Why",
          render: (r) => (
            <span className="text-xs">
              {r.shipmentCode ? <span className="font-mono">{r.shipmentCode}</span> : r.reason}
            </span>
          ),
        },
        { key: "who", label: "Who", render: (r) => <span className="text-xs">{r.userName}</span> },
      ]}
    />
  );
}

// ---------- Supply list (owner) ----------
