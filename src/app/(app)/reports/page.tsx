"use client";
import { DateBox } from "@/components/date-box";
import { useList } from "@/lib/use-list";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import useSWR from "swr";
import { CalendarDays, Download, FileSpreadsheet, Lightbulb } from "lucide-react";
import { errorStatus, errorText, fetcher } from "@/lib/client";
import { dayKey, moveDay } from "@/lib/dates";
import { useApp } from "@/components/app-context";
import { BarChart } from "@/components/charts";
import {
  Alert,
  LinkButton,
  Empty,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  SideScroll,
  Tabs,
  clsx,
  OldRows,
} from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as ReportsGet } from "@/app/api/v1/reports/route";
import type { GET as ReportsOneGet } from "@/app/api/v1/reports/[type]/route";
import type { GET as ReportsSmartGet } from "@/app/api/v1/reports/smart/route";
import type { ReportValue } from "@/modules/reports/service";
import { many } from "@/lib/plural";

const RANGES = [
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
  { key: "90", label: "Last 3 months" },
  { key: "365", label: "Last year" },
  { key: "custom", label: "Pick dates" },
];

export default function ReportsPage() {
  const { user, can, on, dayText } = useApp();
  const [open, setOpen] = useState(false); // phones: the dates and the branch are shown
  const [tab, setTab] = useAddress("tab", on("smart_reports") ? "smart" : "money");
  const [range, setRange] = useAddress(
    "days",
    "30",
    RANGES.map((r) => r.key),
  );
  // The two dates are used when the person picks own dates. If not, they come from "Last 7 days" and so on.
  const [ownFrom, setFrom] = useAddress("from", "");
  const [ownTo, setTo] = useAddress("to", "");
  const custom = range === "custom";
  const today = dayKey(new Date(), user.timeZone);
  const from = custom ? ownFrom : moveDay(today, 1 - Number(range));
  const to = custom ? ownTo : today;
  const [branchId, setBranchId] = useAddress("branchId", "");
  const { data: types, error: typesError } = useSWR<ApiData<typeof ReportsGet>>("/reports", fetcher);
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);

  // This list shows how things are now, so the dates do nothing.
  const noDates = tab === "not_picked_up";
  const pickRange = (v: string) => {
    // "Pick dates" starts with the dates that are on the screen now.
    setFrom(v === "custom" ? from : "");
    setTo(v === "custom" ? to : "");
    setRange(v);
  };
  const pickDates = (a: string, b: string) => {
    setRange("custom");
    setFrom(a);
    setTo(b);
  };
  const branchName = user.allBranches
    ? branchId
      ? (br?.branches.find((b) => b.id === branchId)?.name ?? "")
      : "All branches"
    : (user.branchName ?? "");
  const qs = new URLSearchParams({ from, to, ...(branchId ? { branchId } : {}) }).toString();
  const tabs = [
    ...(on("smart_reports") ? [{ key: "smart", label: "Smart report" }] : []),
    ...(types?.types ?? []).map((t) => ({ key: t.key, label: t.label })),
  ];

  return (
    <div>
      <PageHeader title="Reports" sub="Choose a report and the dates. You can download it as Excel or PDF." />
      {/* Phone: the dates and the branch are behind one button. */}
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="card mb-3 flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm sm:hidden"
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          {[
            !noDates && (custom ? `${dayText(from)} to ${dayText(to)}` : RANGES.find((r) => r.key === range)?.label),
            branchName,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="font-medium text-brand">{open ? "Close" : "Change"}</span>
      </button>
      <div className={clsx("card mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4", !open && "max-sm:hidden")}>
        <Field label="Dates">
          <Select disabled={noDates} value={range} onChange={(e) => pickRange(e.target.value)}>
            {RANGES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="From">
          <DateBox disabled={noDates} value={from} max={to} onChange={(e) => pickDates(e.target.value, to)} />
        </Field>
        <Field label="To">
          <DateBox disabled={noDates} value={to} min={from} onChange={(e) => pickDates(from, e.target.value)} />
        </Field>
        {user.allBranches ? (
          <Field label="Branch">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">All branches</option>
              {(br?.branches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}, {b.city.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="Branch">
            <Input value={user.branchName ?? ""} disabled />
          </Field>
        )}
      </div>
      {/* Phone: a list with every report. Bigger screens: all names, on two lines when there is no room for one. */}
      <Field label="Report" className="mb-4 sm:hidden">
        <Select value={tab} onChange={(e) => setTab(e.target.value)}>
          {tabs.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="hidden sm:block">
        <Tabs wrap tabs={tabs} value={tab} onChange={setTab} />
      </div>
      {/* The names of the reports did not load. Before, only "Smart report" was there and nothing said why. */}
      {!types && typesError && tab === "smart" && (
        <div className="card mb-4">
          <Skeleton rows={1} />
        </div>
      )}
      {tab === "smart" ? <Smart qs={qs} /> : <Table type={tab} qs={qs} canExport={can("reports.export")} />}
    </div>
  );
}

function Table({ type, qs, canExport }: { type: string; qs: string; canExport: boolean }) {
  const { data, error, loading } = useList<ApiData<typeof ReportsOneGet>>(`/reports/${type}?${qs}`);
  const { dayText } = useApp();
  const url = (f: string) => `/api/v1/reports/${type}?${qs}&format=${f}`;
  const fmt = (v: ReportValue, t?: string) =>
    v == null || v === ""
      ? ""
      : t === "money"
        ? Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : t === "number"
          ? Number(v).toLocaleString("en-US")
          : dayText(String(v)); // "2026-12-24" -> "24 Dec 2026".
  /** Money that is lost or missing is red. */
  const minus = (r: Record<string, ReportValue>, key: string) =>
    (key === "profit" || key === "left") && Number(r[key]) < 0;
  if (!data)
    return errorStatus(error) === 403 ? (
      <Alert kind="danger">{errorText(error)}</Alert>
    ) : (
      <div className="card">
        <Skeleton rows={8} />
      </div>
    );
  return (
    <OldRows on={loading}>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
          <div className="text-sm text-slate-500">
            {data.note}{" "}
            <span className={clsx("whitespace-nowrap", data.noDates && "hidden")}>
              ({dayText(data.from)} to {dayText(data.to)})
            </span>
          </div>
          {canExport && (
            <div className="flex gap-2">
              <LinkButton
                file
                href={url("xlsx")}
                variant="secondary"
                size="sm"
                icon={<FileSpreadsheet className="h-4 w-4" />}
              >
                Excel
              </LinkButton>
              <LinkButton file href={url("pdf")} variant="secondary" size="sm" icon={<Download className="h-4 w-4" />}>
                PDF
              </LinkButton>
            </div>
          )}
        </div>
        {data.warning && (
          <Alert kind="warn" className="m-3">
            {data.warning}
          </Alert>
        )}
        {!data.rows.length ? (
          <Empty
            title="No data"
            text={data.noDates ? "Nothing waits too long now." : "There is nothing for these dates. Try other dates."}
          />
        ) : (
          <>
            {/* Phone: one card for each line, so nobody has to slide a wide table. The totals come first. */}
            <div
              className="flex flex-col divide-y divide-slate-100 sm:hidden dark:divide-slate-800"
              data-testid="report-cards"
            >
              {data.rows.map((r, i: number) => (
                <div
                  key={i}
                  className={clsx(
                    "p-3 text-sm",
                    r._total && "order-first border-b bg-slate-50 font-semibold dark:bg-slate-800/60",
                  )}
                >
                  <div className="font-semibold">
                    {r._total ? "Total" : fmt(r[data.columns[0].key], data.columns[0].type) || "—"}
                  </div>
                  <dl className="mt-1 space-y-0.5">
                    {data.columns.slice(1).map((c) => {
                      const v = fmt(r[c.key], c.type);
                      return (
                        v && (
                          <div key={c.key} className="flex justify-between gap-3">
                            <dt className="text-slate-500">{c.label}</dt>
                            <dd
                              className={clsx(
                                "min-w-0 text-right tabular-nums [overflow-wrap:anywhere]",
                                minus(r, c.key) && "text-red-600",
                              )}
                            >
                              {v}
                            </dd>
                          </div>
                        )
                      );
                    })}
                  </dl>
                </div>
              ))}
            </div>
            <SideScroll outer="max-sm:hidden" className="max-h-[65vh]">
              <table className="w-full">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900">
                  <tr>
                    {data.columns.map((c) => (
                      <th key={c.key} className={clsx("th whitespace-nowrap", c.type && "text-right")}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.rows.map((r, i: number) => (
                    <tr key={i} className={clsx(r._total && "bg-slate-50 font-semibold dark:bg-slate-800/60")}>
                      {data.columns.map((c, j: number) => (
                        <td
                          key={c.key}
                          className={clsx(
                            "td whitespace-nowrap",
                            c.type && "text-right tabular-nums",
                            minus(r, c.key) && "text-red-600",
                          )}
                        >
                          {r._total && j === 0 ? "Total" : fmt(r[c.key], c.type)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </SideScroll>
          </>
        )}
      </div>
    </OldRows>
  );
}

function Smart({ qs }: { qs: string }) {
  const { data, loading } = useList<ApiData<typeof ReportsSmartGet>>(`/reports/smart?${qs}`);
  if (!data)
    return (
      <div className="card">
        <Skeleton rows={8} />
      </div>
    );
  const maxRoute = Math.max(1, ...data.routes.map((r) => r.count));
  return (
    <OldRows on={loading}>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4 lg:col-span-2">
          <h2 className="mb-2 flex items-center gap-2 font-semibold">
            <Lightbulb className="h-4 w-4 text-amber-500" /> What we see
          </h2>
          {data.tips.length ? (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {data.tips.map((t: string) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Not enough data yet.</p>
          )}
        </div>
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">Busiest routes</h2>
          <div className="space-y-2">
            {data.routes.map((r) => (
              <div key={r.route} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{r.route}</span>
                  <span className="shrink-0 tabular-nums text-slate-500">{many(r.count, "item")}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-2 rounded-full bg-brand" style={{ width: `${(r.count / maxRoute) * 100}%` }} />
                </div>
              </div>
            ))}
            {!data.routes.length && <p className="text-sm text-slate-500">No items in these dates.</p>}
          </div>
        </div>
        <div className="card p-4">
          <h2 className="mb-1 font-semibold">Slowest branches</h2>
          <p className="mb-3 text-xs text-slate-500">Average time from saving the item to "ready to pick up".</p>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.slow.map((s, i: number) => (
                <tr key={s.branch}>
                  <td className="py-1.5 [overflow-wrap:anywhere]">{s.branch}</td>
                  <td
                    className={clsx(
                      "whitespace-nowrap py-1.5 pl-3 text-right tabular-nums",
                      i === 0 && "font-semibold text-amber-700 dark:text-amber-500",
                    )}
                  >
                    {s.hours < 48 ? many(Math.round(s.hours), "hour") : many(Math.round(s.hours / 24), "day")}
                  </td>
                  <td className="whitespace-nowrap py-1.5 pl-3 text-right text-xs text-slate-500">
                    {many(s.count, "item")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.slow.length && <p className="text-sm text-slate-500">Not enough data yet.</p>}
        </div>
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">Items by day of the week</h2>
          <BarChart labels={data.days.labels} values={data.days.values} format={(v) => many(v, "item")} />
        </div>
        <div className="card p-4">
          <h2 className="mb-3 font-semibold">Items by hour of the day</h2>
          <BarChart labels={data.hours.labels} values={data.hours.values} format={(v) => many(v, "item")} />
        </div>
      </div>
    </OldRows>
  );
}
