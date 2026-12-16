"use client";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import useSWRInfinite from "swr/infinite";
import useSWR from "swr";
import { fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Badge, Button, Empty, Field, Input, PageHeader, Select, SidePanel } from "@/components/ui";
import { DataTable } from "@/components/data-table";

const ACTIONS = [
  ["", "All actions"], ["login", "Logins"], ["shipment", "Shipments"], ["payment", "Payments"], ["batch", "Flight batches"], ["scan", "Scans"], ["pickup", "Pick ups"],
  ["moneycheck", "Money checks"], ["request", "Refunds and returns"], ["user", "Workers"], ["role", "Roles"], ["branch", "Branches"], ["price", "Prices"], ["settings", "Settings"], ["feature", "Feature switches"], ["message", "Messages"],
];

export default function ActivityPage() {
  const { user, date } = useApp();
  const [q, setQ] = useState("");
  const [deb, setDeb] = useState("");
  const sp = useSearchParams();
  const router = useRouter();
  const [action, setAction] = useState(sp.get("action") ?? "");
  const only = { userId: sp.get("userId") ?? "", entityId: sp.get("entityId") ?? "" };
  const [branchId, setBranchId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<any>(null);
  useEffect(() => { const t = setTimeout(() => setDeb(q), 250); return () => clearTimeout(t); }, [q]);
  const { data: br } = useSWR(user.allBranches ? "/branches" : null, fetcher);
  const params = new URLSearchParams({ q: deb, action, branchId, from, to, ...(only.userId ? { userId: only.userId } : {}), ...(only.entityId ? { entityId: only.entityId } : {}) });
  const { data, size, setSize, isValidating } = useSWRInfinite((i, prev) => (i && !prev?.next ? null : `/activity?${params}${i ? `&cursor=${prev.next}` : ""}`), fetcher);
  const items = data?.flatMap((d) => d.items) ?? [];
  const more = data?.[data.length - 1]?.next;

  return (
    <div>
      <PageHeader title="Activity Log" sub={`Who did what, and when. Nobody can change or delete it.${user.allBranches ? "" : " You see your branch only."}`} />
      {(only.userId || only.entityId) && (
        <div className="mb-3 flex items-center gap-2 text-sm">
          <Badge color="blue">{only.userId ? "Showing one person only" : "Showing one record only"}</Badge>
          <Button size="sm" variant="ghost" onClick={() => router.push("/activity")}>Show all</Button>
        </div>
      )}
      <DataTable
        id="activity"
        rows={data ? items : undefined}
        search={{ value: q, onChange: setQ, placeholder: "Search text or name" }}
        filters={<>
          <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Action">{ACTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          {user.allBranches && (
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {br?.branches?.map((b: any) => <option key={b.id} value={b.id}>{b.name}, {b.city.name}</option>)}
            </Select>
          )}
          <Field label="From date"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To date"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </>}
        activeFilters={(action ? 1 : 0) + (branchId ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0)}
        onClearFilters={() => { setAction(""); setBranchId(""); setFrom(""); setTo(""); }}
        onRowClick={(a: any) => setOpen(a)}
        empty={<Empty title="Nothing found" />}
        columns={[
          { key: "at", label: "When", sort: (a: any) => new Date(a.at).getTime(), render: (a: any) => <span className="whitespace-nowrap text-xs text-slate-500">{date(a.at, true)}</span> },
          { key: "action", label: "Action", mobile: "sub", sort: (a: any) => a.action, render: (a: any) => <Badge color={a.action.includes("wrong") || a.action.includes("locked") || a.action.includes("cancel") ? "red" : "gray"}>{a.action}</Badge> },
          { key: "who", label: "Who", mobile: "title", sort: (a: any) => a.userName, render: (a: any) => <span className="whitespace-nowrap font-medium">{a.userName}</span> },
          { key: "what", label: "What", canHide: false, render: (a: any) => <span className="line-clamp-2 text-slate-600 dark:text-slate-300">{a.summary}</span> },
        ]}
      />
      {more && <div className="mt-3 text-center"><Button variant="secondary" loading={isValidating} onClick={() => setSize(size + 1)}>Load older activity</Button></div>}
      <SidePanel open={!!open} onClose={() => setOpen(null)} title="Activity details">
        {open && (
          <div className="space-y-3 text-sm">
            <Field label="When">{date(open.at, true)}</Field>
            <Field label="Who">{open.userName}</Field>
            <Field label="What"><Badge>{open.action}</Badge> {open.summary}</Field>
            {open.entityId && <Field label="Record">{open.entity} · {open.entityId}</Field>}
            {open.ip && <Field label="Internet address (IP)">{open.ip}</Field>}
            {open.before && <Field label="Old values"><pre className="overflow-x-auto rounded-lg bg-slate-100 p-2 text-xs dark:bg-slate-800">{JSON.stringify(open.before, null, 2)}</pre></Field>}
            {open.after && <Field label="New values"><pre className="overflow-x-auto rounded-lg bg-slate-100 p-2 text-xs dark:bg-slate-800">{JSON.stringify(open.after, null, 2)}</pre></Field>}
          </div>
        )}
      </SidePanel>
    </div>
  );
}
