"use client";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  Activity,
  AlertTriangle,
  BellRing,
  Clock,
  Database,
  HardDrive,
  MessageSquareWarning,
  ShieldAlert,
  Timer,
} from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import type { ApiData } from "@/lib/api-types";
import type { GET } from "@/app/api/v1/watchdog/route";
import { useApp } from "@/components/app-context";
import { BarChart } from "@/components/charts";
import {
  Badge,
  Button,
  Empty,
  PageHeader,
  Skeleton,
  Stat,
  Tabs,
  clsx,
  useToast,
  type BadgeColor,
} from "@/components/ui";
import { many } from "@/lib/plural";

const TYPES: Record<string, { label: string; color: BadgeColor }> = {
  watchdog: { label: "Strange activity", color: "amber" },
  money_diff: { label: "Money difference", color: "red" },
  money_open: { label: "Money not confirmed", color: "amber" },
  health: { label: "System", color: "red" },
  late: { label: "Late items", color: "amber" },
  refund: { label: "Refund", color: "blue" },
};

const JOB_NAMES: Record<string, string> = {
  "messages.retry": "Send messages again",
  "pickup.not_picked_up": "Find items not picked up",
  "pickup.reminder": "Remind receivers to pick up",
  "summary.daily": "Send the daily summary to Telegram",
  "money.check": "Find money that is not confirmed",
  "late.check": "Find late items",
  "watchdog.check": "Look for strange activity",
  "health.check": "Check system health",
  "archive.old": "Move old items to archive",
  "outside.alerts": "Send phone alerts (Telegram)",
  "backup.report": "Send the backup to Telegram",
};

/** "6 minutes", "5 hours", "3 days". Before, a new start showed "0.1 hours". */
const runningFor = (hours: number) =>
  hours < 1
    ? many(Math.max(1, Math.round(hours * 60)), "minute")
    : hours < 48
      ? many(Math.round(hours), "hour")
      : many(Math.round(hours / 24), "day");

export default function WatchdogPage() {
  const { date, when, can } = useApp();
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  const [tab, setTab] = useAddress<"activity" | "health">("tab", "activity", ["activity", "health"]);
  const [type, setType] = useAddress("kind", "");
  const { data } = useSWR<ApiData<typeof GET>>("/watchdog", fetcher, { refreshInterval: 30000 });
  if (!data)
    return (
      <div>
        <PageHeader title="Watchdog" />
        <div className="card">
          <Skeleton rows={8} />
        </div>
      </div>
    );
  const h = data.health;
  const alerts = data.alerts.filter((a) => !type || a.type === type);
  const counts = data.alerts.reduce((m: Record<string, number>, a) => ((m[a.type] = (m[a.type] ?? 0) + 1), m), {});

  return (
    <div>
      <PageHeader
        title="Watchdog"
        sub="It watches the system for you: strange activity, money problems, late items and system health."
      />
      <Tabs
        tabs={[
          { key: "activity", label: `Strange activity (${data.alerts.length})` },
          { key: "health", label: "System health" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "activity" ? (
        <div>
          <div className="mb-3 flex flex-wrap gap-2">
            <button
              onClick={() => setType("")}
              aria-pressed={!type}
              className={clsx(
                "rounded-full border px-3 py-1 text-sm",
                !type ? "border-brand bg-brand text-white" : "border-slate-200 dark:border-slate-700",
              )}
            >
              All
            </button>
            {Object.entries(TYPES).map(([k, v]) => (
              <button
                key={k}
                onClick={() => setType(k)}
                aria-pressed={type === k}
                className={clsx(
                  "rounded-full border px-3 py-1 text-sm",
                  type === k ? "border-brand bg-brand text-white" : "border-slate-200 dark:border-slate-700",
                )}
              >
                {v.label} ({counts[k] ?? 0})
              </button>
            ))}
          </div>
          <div className="card divide-y divide-slate-100 dark:divide-slate-800">
            {!alerts.length && (
              <Empty
                icon={<ShieldAlert className="h-6 w-6" />}
                title="All good"
                text="Nothing strange in the last 30 days."
              />
            )}
            {alerts.map((a) => {
              const inner = (
                // Phone: the time goes under the text, so the text has the whole line.
                <div className="flex items-start gap-x-3 gap-y-1 p-3 max-sm:flex-wrap">
                  <AlertTriangle
                    className={clsx(
                      "mt-0.5 h-4 w-4 shrink-0",
                      a.level === "danger" ? "text-red-500" : a.level === "warn" ? "text-amber-500" : "text-slate-400",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{a.title}</span>
                      <Badge color={TYPES[a.type]?.color ?? "gray"}>{TYPES[a.type]?.label ?? a.type}</Badge>
                    </div>
                    {a.body && <p className="mt-0.5 text-sm text-slate-500">{a.body}</p>}
                  </div>
                  <span
                    className="shrink-0 text-xs text-slate-500 max-sm:w-full max-sm:pl-7 dark:text-slate-400"
                    title={date(a.createdAt, true)}
                  >
                    {when(a.createdAt)}
                  </span>
                </div>
              );
              return a.link ? (
                <Link
                  key={a.id}
                  href={a.link}
                  prefetch={false}
                  className="block hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  {inner}
                </Link>
              ) : (
                <div key={a.id}>{inner}</div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Database answer time"
              value={`${h.dbMs} ms`}
              sub={h.dbMs < 100 ? "Fast" : h.dbMs < 500 ? "OK" : "Slow"}
              icon={<Database className="h-4 w-4" />}
            />
            <Stat
              label="Average page time"
              value={`${h.avgMs} ms`}
              sub={`${h.requests} requests in the last minutes`}
              icon={<Timer className="h-4 w-4" />}
            />
            <Stat
              label="Errors (last minutes)"
              value={<span className={h.errors ? "text-red-600" : ""}>{h.errors}</span>}
              icon={<AlertTriangle className="h-4 w-4" />}
            />
            <Stat
              label="Running for"
              value={runningFor(h.uptimeHours)}
              sub={`Memory: ${h.memoryMb} MB`}
              icon={<Clock className="h-4 w-4" />}
            />
            <Stat label="Database size" value={h.dbSize} icon={<HardDrive className="h-4 w-4" />} />
            {h.failedMessages !== null && (
              <Stat
                label="Messages failed (24 hours)"
                value={
                  <span className={h.failedMessages ? "text-amber-700 dark:text-amber-400" : ""}>
                    {h.failedMessages}
                  </span>
                }
                icon={<MessageSquareWarning className="h-4 w-4" />}
              />
            )}
            {h.messages && (
              <Stat
                label="WhatsApp / SMS"
                value={
                  <span className="text-base">
                    {h.messages.WHATSAPP ? "WhatsApp ready" : "WhatsApp not set"} ·{" "}
                    {h.messages.SMS ? "SMS ready" : "SMS not set"}
                  </span>
                }
                icon={<Activity className="h-4 w-4" />}
              />
            )}
          </div>
          <div className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="mb-1 flex items-center gap-2 font-semibold">
                  <BellRing className="h-4 w-4" /> Phone alerts
                </h2>
                <p className="text-sm text-slate-500">
                  You get a Telegram message when the database, SMS, the backup or the disk stops working, and again
                  when it is fixed.
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-sm">
                  <Badge color={h.phoneAlerts?.telegram ? "green" : "amber"}>
                    {h.phoneAlerts?.telegram ? "Telegram is set up" : "Telegram is not set up"}
                  </Badge>
                  <Badge color={h.phoneAlerts?.heartbeat ? "green" : "amber"}>
                    {h.phoneAlerts?.heartbeat ? "Outside checker is set up" : "Outside checker is not set up"}
                  </Badge>
                  {h.backup && (
                    <Badge color={h.backup.locked ? "green" : "amber"}>
                      {h.backup.locked ? "Backup files have a password" : "Backup files have no password"}
                    </Badge>
                  )}
                  {h.backup && (
                    <Badge color={h.backup.copy === "ok" ? "green" : "amber"}>
                      {h.backup.copy === "ok"
                        ? "Second backup copy works"
                        : h.backup.copy === "off"
                          ? "Second backup copy is not set up"
                          : "Second backup copy is not working"}
                    </Badge>
                  )}
                </div>
                {!(h.phoneAlerts?.telegram && h.phoneAlerts?.heartbeat) && (
                  <p className="mt-2 text-xs text-slate-500">
                    {!h.phoneAlerts?.telegram && "The super admin can set up Telegram in Settings > Telegram. "}
                    {!h.phoneAlerts?.heartbeat &&
                      "Your IT person can set up the outside checker. The steps are in docs/ALERTS.md."}
                  </p>
                )}
              </div>
              {can("settings.manage") && h.phoneAlerts?.telegram && (
                <Button
                  variant="secondary"
                  loading={testing}
                  onClick={async () => {
                    setTesting(true);
                    try {
                      await api("/watchdog/test-alert", { method: "POST" });
                      toast.ok("Test alert sent. Look at Telegram on your phone.");
                    } catch (e) {
                      toast.error(errorText(e));
                    }
                    setTesting(false);
                  }}
                >
                  Send a test alert
                </Button>
              )}
            </div>
          </div>
          <div className="card p-4">
            <h2 className="mb-1 font-semibold">Database answer time (last 24 hours)</h2>
            <p className="mb-3 text-xs text-slate-500">Checked every 5 minutes. Lower is better.</p>
            {h.checks.length ? (
              <BarChart
                labels={h.checks.map((c) => date(c.at, true))}
                values={h.checks.map((c) => c.dbMs)}
                format={(v) => `${v} ms`}
                height={120}
              />
            ) : (
              <p className="text-sm text-slate-500">No checks yet. The first check runs a few minutes after start.</p>
            )}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card">
              <h2 className="border-b border-slate-200 p-3 font-semibold dark:border-slate-800">Background work</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {h.jobs.map((j) => (
                  <div key={j.name} className="flex items-center justify-between gap-2 p-3 text-sm">
                    <span>{JOB_NAMES[j.name] ?? j.name}</span>
                    <span className="flex items-center gap-2 text-xs text-slate-500">
                      {date(j.at, true)}
                      <Badge color={j.out.startsWith("ok") ? "green" : "red"}>
                        {j.out.startsWith("ok") ? "OK" : "Problem"}
                      </Badge>
                    </span>
                  </div>
                ))}
                {!h.jobs.length && (
                  <p className="p-3 text-sm text-slate-500">
                    Background work starts 20 seconds after the system starts.
                  </p>
                )}
              </div>
            </div>
            <div className="card">
              <h2 className="border-b border-slate-200 p-3 font-semibold dark:border-slate-800">
                Slowest pages (7 days)
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {h.slow.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                    <span className="truncate font-mono text-xs">{s.path}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      {(s.ms / 1000).toFixed(1)} s · {date(s.at, true)}
                    </span>
                  </div>
                ))}
                {!h.slow.length && <p className="p-3 text-sm text-slate-500">No slow pages. Good.</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
