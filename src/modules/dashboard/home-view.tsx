"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import useSWR from "swr";
import {
  PackagePlus,
  HandHelping,
  ScanLine,
  Plane,
  Wallet,
  Package,
  Clock,
  AlertTriangle,
  PlaneLanding,
  Building2,
  UserCog,
  Tags,
  Settings,
  Timer,
  Map as MapIcon,
} from "lucide-react";
import { fetcher } from "@/lib/client";
import { useCanOpen } from "@/components/can-open";
import { useBottomBar } from "@/components/bottom-bar";
import { NAV } from "@/components/nav";
import { FirstSteps } from "./first-steps";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { BarChart } from "@/components/charts";
import { Alert, PageHeader, Skeleton, clsx } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as DashboardGet } from "@/app/api/v1/dashboard/route";
import { many } from "@/lib/plural";
import { TodoCard } from "./todo-card";

const BranchMap = dynamic(() => import("@/components/branch-map"), {
  ssr: false,
  loading: () => <div className="h-80 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />,
});

type Quick = { href: string; label: string; icon: typeof PackagePlus; key?: string };

// Home page. Different for each role.
export default function HomeView() {
  const { user, can, on, branding, decoration } = useApp();
  const { data } = useSWR<ApiData<typeof DashboardGet>>(can("shipments.view") ? "/dashboard" : null, fetcher, {
    refreshInterval: 60_000,
  });
  const links = [
    can("shipments.create") && { href: "/shipments/new", label: "New shipment", icon: PackagePlus, key: "Alt N" },
    can("pickup.do") && on("pickup") && { href: "/pickup", label: "Pick up", icon: HandHelping, key: "Alt P" },
    can("scan.do") && on("scan") && { href: "/scan", label: "Scan", icon: ScanLine, key: "Alt C" },
    can("batches.manage") && on("batches") && { href: "/batches", label: "Flight batches", icon: Plane, key: "Alt B" },
    can("moneycheck.do") && on("money_check") && { href: "/money-check", label: "Money check", icon: Wallet },
    user.allBranches && can("branches.manage") && { href: "/places", label: "Branches", icon: Building2 },
    user.allBranches && can("users.view") && { href: "/workers", label: "Workers", icon: UserCog },
    can("prices.manage") && { href: "/prices", label: "Prices", icon: Tags },
    can("settings.manage") && { href: "/settings", label: "Settings", icon: Settings },
  ].filter(Boolean) as Quick[];

  // A role with few rights: before, Home was empty for it. Now it shows every page of the menu it can open.
  const canOpen = useCanOpen();
  const few = !can("shipments.view");
  const pages = few
    ? NAV.flatMap((g) => g.items).filter((i) => !["/", "/alerts", "/help"].includes(i.href) && canOpen(i.href))
    : [];
  const quick = few ? pages : links.slice(0, 5);
  // On a phone these pages are in the bar at the bottom already (see bottom-bar.tsx).
  const inBar = useBottomBar().map((i) => i.href);
  const c = data?.cards;
  const QUICK_TONE = [
    "text-blue-500 bg-blue-500/10",
    "text-emerald-500 bg-emerald-500/10",
    "text-violet-500 bg-violet-500/10",
    "text-amber-500 bg-amber-500/10",
    "text-rose-500 bg-rose-500/10",
  ];
  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {`Hello, ${user.name.split(" ")[0]}`}
            {decoration?.greeting}
          </span>
        }
        subOnPhone
        sub={user.branchName ? `${user.roleName} · ${user.branchName}` : `${user.roleName} · ${branding.name}`}
      />
      <div
        className={clsx(
          "mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.75rem),1fr))] gap-3 sm:grid-cols-3 lg:grid-cols-5",
          !few && quick.every((l) => inBar.includes(l.href)) && "max-lg:not-short:hidden",
        )}
      >
        {quick.map((l: Quick, i) => (
          <Link
            key={l.href}
            href={l.href}
            className={clsx(
              "card group flex items-center gap-2.5 p-2.5 transition sm:gap-3 sm:p-3 hover:border-brand hover:shadow-sm",
              !few && inBar.includes(l.href) && "max-lg:not-short:hidden",
            )}
          >
            <span
              className={clsx(
                "grid h-10 w-10 shrink-0 place-items-center rounded-lg transition group-hover:scale-105",
                QUICK_TONE[i % QUICK_TONE.length],
              )}
            >
              <l.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight sm:text-base">{l.label}</span>
              {!few && l.key && on("shortcuts") && (
                <span className="hidden text-[11px] text-slate-500 lg:inline">{l.key}</span>
              )}
            </span>
          </Link>
        ))}
      </div>
      {few && !pages.length && (
        <Alert>There is nothing to do here for your role right now. If you need something, ask your manager.</Alert>
      )}
      {data?.setup && <FirstSteps setup={data.setup} />}
      {can("shipments.view") &&
        (!data || !c ? (
          <Skeleton rows={6} />
        ) : (
          <div className="space-y-4">
            {!data.setup && <TodoCard list={data.todo} />}
            {/* Number cards (soft colors, like Fleetbase) */}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.75rem),1fr))] gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
              <Tile
                tone="blue"
                icon={Package}
                value={data.role === "worker" ? (c.mine ?? 0) : c.savedToday}
                label={data.role === "worker" ? "Items I saved today" : "Items saved today"}
              />
              <Tile
                tone="amber"
                icon={Clock}
                value={c.waitingBatch}
                label="Waiting for a batch"
                href={can("batches.manage") && on("batches") ? "/batches" : "/shipments?status=SAVED"}
              />
              <Tile
                tone="purple"
                icon={PlaneLanding}
                value={c.onTheWay}
                label={user.allBranches ? "On the way" : "Coming to my branch"}
                href={canOpen("/incoming") ? "/incoming" : undefined}
              />
              <Tile
                tone="green"
                icon={HandHelping}
                value={c.ready}
                label="Ready to pick up"
                href={canOpen("/pickup") ? "/pickup" : "/shipments?status=READY"}
              />
              <Tile
                tone="red"
                icon={AlertTriangle}
                value={c.notPicked}
                label="Not picked up (too long)"
                href="/shipments?status=NOT_PICKED_UP"
              />
              <Tile tone="red" icon={Timer} value={c.late} label="Late items" href="/shipments?status=LATE" />
            </div>
            {/* Money today: one card for each money type. Hidden for roles that may not see money. */}
            {data.money !== "none" && (
              <div className="card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-800">
                  <Wallet className="h-4 w-4 text-emerald-500" />
                  {data.money === "mine"
                    ? "Money I took today"
                    : !user.allBranches
                      ? "Today's branch income"
                      : "Money today (all branches)"}
                </div>
                {data.moneyToday.length === 0 ? (
                  <div className="px-4 py-5 text-2xl font-bold text-slate-500 dark:text-slate-400">0</div>
                ) : (
                  <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    {data.moneyToday.map((m) => (
                      <div key={m.currency} className="tint-green rounded-lg border px-4 py-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          {m.currency}
                        </div>
                        <div className="mt-0.5 text-2xl font-bold tracking-tight">
                          {formatMoney(m.amount, m.currency)}
                        </div>
                        <div className="text-xs text-slate-500">{many(m.count, "payment")}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {data.map && (
              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-800">
                  <span className="flex items-center gap-2">
                    <MapIcon className="h-4 w-4 text-blue-500" />
                    Map: items between cities
                  </span>
                  <span className="text-xs font-normal text-slate-500">
                    Orange lines = items flying between cities. Updates every minute.
                  </span>
                </div>
                <div className="p-3">
                  <BranchMap branches={data.map.branches} routes={data.map.routes} />
                </div>
                {data.map.notDrawn?.length > 0 && (
                  <div
                    className="mx-3 mb-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                    data-testid="map-not-drawn"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      {data.map.notDrawn.map((n: { city: string; count: number }) => (
                        <p key={n.city}>
                          {n.count} {n.count === 1 ? "item is" : "items are"} on the way but not on the map: {n.city}{" "}
                          has no branch with a map place.
                        </p>
                      ))}
                      {can("branches.manage") && (
                        <p className="mt-1">
                          <Link href="/places" className="font-medium underline">
                            Add a map place on the Branches page
                          </Link>
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {on("dashboard") && (
              <div className="grid gap-4 lg:grid-cols-2">
                <ChartCard title="Items per day (last 14 days)">
                  <BarChart labels={data.chart.days} values={data.chart.items} format={(v) => many(v, "item")} />
                </ChartCard>
                {data.chart.money.map((m, i: number) => (
                  <ChartCard
                    key={m.currency}
                    title={`Money per day in ${m.currency}${i === 0 ? " (last 14 days)" : ""}`}
                  >
                    <BarChart
                      labels={data.chart.days}
                      values={m.values}
                      format={(v) => formatMoney(v, m.currency)}
                      color="#10b981"
                      height={i === 0 ? undefined : 110}
                    />
                  </ChartCard>
                ))}
              </div>
            )}
          </div>
        ))}
    </div>
  );
}

const TILE: Record<string, { box: string; icon: string }> = {
  blue: { box: "tint-blue", icon: "text-blue-500" },
  green: { box: "tint-green", icon: "text-emerald-500" },
  purple: { box: "tint-purple", icon: "text-violet-500" },
  amber: { box: "tint-amber", icon: "text-amber-500" },
  red: { box: "tint-red", icon: "text-red-500" },
};

/** A big number with a colored icon on top (like Fleetbase). */
function Tile({
  tone,
  icon: Icon,
  value,
  label,
  href,
}: {
  tone: keyof typeof TILE;
  icon: typeof Package;
  value: number;
  label: string;
  href?: string;
}) {
  const body = (
    <div
      className={clsx(
        "flex h-full flex-col items-center justify-center rounded-xl border px-1.5 py-2.5 text-center transition sm:px-3 sm:py-4",
        TILE[tone].box,
        href && "hover:-translate-y-0.5 hover:shadow-md",
      )}
    >
      <Icon className={clsx("mb-1 h-5 w-5 sm:mb-2 sm:h-7 sm:w-7", TILE[tone].icon)} />
      <div
        className={clsx(
          "text-2xl font-bold tracking-tight sm:text-3xl",
          tone === "red" && value > 0 && "text-red-600 dark:text-red-400",
        )}
      >
        {value}
      </div>
      <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{label}</div>
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-800">{title}</div>
      <div className="p-4">{children}</div>
    </div>
  );
}
