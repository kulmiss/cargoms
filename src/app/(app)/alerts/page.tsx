"use client";
import Link from "next/link";
import useSWR from "swr";
import { api, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Button, Empty, PageHeader, Skeleton, clsx } from "@/components/ui";

export default function AlertsPage() {
  const { data, mutate } = useSWR("/alerts", fetcher);
  const { date } = useApp();
  return (
    <div>
      <PageHeader title="Alerts" sub="Late items, failed messages, Watchdog warnings and more." actions={<Button variant="secondary" onClick={async () => { await api("/alerts", { method: "POST" }); mutate(); }}>Mark all as read</Button>} />
      <div className="card divide-y divide-slate-100 dark:divide-slate-800">
        {!data ? <Skeleton /> : data.alerts.length === 0 ? <Empty title="No alerts" text="All is good." /> : data.alerts.map((a: any) => (
          <div key={a.id} className={clsx("flex items-start gap-3 p-3", !a.read && "bg-brand-50/50 dark:bg-slate-800/40")}>
            <span className={clsx("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", a.level === "danger" ? "bg-red-500" : a.level === "warn" ? "bg-amber-500" : "bg-blue-500")} />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{a.title}</div>
              {a.body && <div className="text-sm text-slate-500">{a.body}</div>}
              <div className="mt-0.5 text-xs text-slate-400">{date(a.createdAt, true)}</div>
            </div>
            {a.link && <Link href={a.link} onClick={() => api(`/alerts/${a.id}`, { method: "POST" })} className="text-sm text-brand hover:underline">Open</Link>}
          </div>
        ))}
      </div>
    </div>
  );
}
