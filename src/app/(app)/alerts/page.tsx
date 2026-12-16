"use client";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Badge, Button, Empty, PageHeader, Select, clsx } from "@/components/ui";
import { DataTable } from "@/components/data-table";

export default function AlertsPage() {
  const { data, mutate } = useSWR("/alerts", fetcher);
  const { date } = useApp();
  const [level, setLevel] = useState("");
  const [unread, setUnread] = useState(false);
  return (
    <div>
      <PageHeader title="Alerts" sub="Late items, failed messages, Watchdog warnings and more." actions={<Button variant="secondary" onClick={async () => { await api("/alerts", { method: "POST" }); mutate(); }}>Mark all as read</Button>} />
      <DataTable
        id="alerts"
        rows={data?.alerts.filter((a: any) => (!level || a.level === level) && (!unread || !a.read))}
        search={{ placeholder: "Search alerts" }}
        filters={<>
          <Select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Kind"><option value="">All kinds</option><option value="danger">Red (danger)</option><option value="warn">Yellow (warning)</option><option value="info">Blue (news)</option></Select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unread} onChange={(e) => setUnread(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" /> Not read only</label>
        </>}
        activeFilters={(level ? 1 : 0) + (unread ? 1 : 0)}
        onClearFilters={() => { setLevel(""); setUnread(false); }}
        empty={<Empty title="No alerts" text="All is good." />}
        columns={[
          { key: "title", label: "Alert", mobile: "title", canHide: false, sort: (a: any) => a.title, text: (a: any) => `${a.title} ${a.body ?? ""}`, render: (a: any) => (
            <span className="flex items-start gap-2.5">
              <span className={clsx("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", a.level === "danger" ? "bg-red-500" : a.level === "warn" ? "bg-amber-500" : "bg-blue-500")} />
              <span className="min-w-0"><span className={clsx("block", !a.read && "font-semibold")}>{a.title}</span>{a.body && <span className="block text-xs text-slate-500">{a.body}</span>}</span>
            </span>
          ) },
          { key: "when", label: "When", sort: (a: any) => new Date(a.createdAt).getTime(), render: (a: any) => <span className="whitespace-nowrap text-slate-500">{date(a.createdAt, true)}</span> },
          { key: "read", label: "Read", mobile: "sub", sort: (a: any) => (a.read ? 1 : 0), render: (a: any) => (a.read ? <Badge>Read</Badge> : <Badge color="blue" dot>New</Badge>) },
          { key: "open", label: "", render: (a: any) => a.link && <Link href={a.link} onClick={() => api(`/alerts/${a.id}`, { method: "POST" })} className="text-sm font-medium text-brand hover:underline">Open</Link> },
        ]}
      />
    </div>
  );
}
