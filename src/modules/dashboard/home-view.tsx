"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import useSWR from "swr";
import { PackagePlus, HandHelping, ScanLine, Plane, Wallet, Package, Clock, AlertTriangle, PlaneLanding, Building2, UserCog, Tags, Settings } from "lucide-react";
import { fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { formatMoney } from "@/lib/money";
import { BarChart } from "@/components/charts";
import { PageHeader, Skeleton, Stat } from "@/components/ui";

const BranchMap = dynamic(() => import("@/components/branch-map"), { ssr: false, loading: () => <div className="h-80 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" /> });

// Home page. Different for each role.
export default function HomeView() {
  const { user, can, on, branding } = useApp();
  const { data } = useSWR(can("shipments.view") ? "/dashboard" : null, fetcher, { refreshInterval: 60_000 });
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
  ].filter(Boolean) as { href: string; label: string; icon: typeof PackagePlus; key?: string }[];

  const c = data?.cards;
  return (
    <div>
      <PageHeader title={`Hello, ${user.name.split(" ")[0]}`} sub={user.branchName ? `${user.roleName} · ${user.branchName}` : `${user.roleName} · ${branding.name}`} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {links.slice(0, 5).map((l) => (
          <Link key={l.href} href={l.href} className="card flex items-center gap-3 p-3 transition hover:border-brand">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand dark:bg-slate-800"><l.icon className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{l.label}</span>
              {l.key && on("shortcuts") && <span className="text-[10px] text-slate-400">{l.key}</span>}
            </span>
          </Link>
        ))}
      </div>
      {can("shipments.view") && (!data ? <Skeleton rows={6} /> : (
        <div className="space-y-4">
          {/* Money today */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="card col-span-2 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">{data.role === "worker" ? "Money I took today" : data.role === "manager" ? "Today's branch income" : "Money today (all branches)"}<Wallet className="h-4 w-4" /></div>
              {data.moneyToday.length === 0 ? <div className="mt-1 text-2xl font-semibold text-slate-400">0</div> : (
                <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1">{data.moneyToday.map((m: any) => <div key={m.currency}><div className="text-2xl font-semibold tracking-tight">{formatMoney(m.amount, m.currency)}</div><div className="text-xs text-slate-500">{m.count} payment(s)</div></div>)}</div>
              )}
            </div>
            <Stat label={data.role === "worker" ? "Items I saved today" : "Items saved today"} value={data.role === "worker" ? c.mine : c.savedToday} icon={<Package className="h-4 w-4" />} />
            <Stat label="Waiting for a batch" value={c.waitingBatch} icon={<Clock className="h-4 w-4" />} />
            <Link href="/incoming"><Stat label={user.allBranches ? "On the way" : "Coming to my branch"} value={c.onTheWay} icon={<PlaneLanding className="h-4 w-4" />} /></Link>
            <Link href="/pickup"><Stat label="Ready to pick up" value={c.ready} icon={<HandHelping className="h-4 w-4" />} /></Link>
            <Link href="/shipments?status=NOT_PICKED_UP"><Stat label="Not picked up (too long)" value={<span className={c.notPicked ? "text-red-600" : ""}>{c.notPicked}</span>} icon={<AlertTriangle className="h-4 w-4" />} /></Link>
            <Stat label="Late items" value={<span className={c.late ? "text-red-600" : ""}>{c.late}</span>} icon={<AlertTriangle className="h-4 w-4" />} />
          </div>
          {on("dashboard") && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="card p-4">
                <div className="mb-3 text-sm font-semibold">Items per day (last 14 days)</div>
                <BarChart labels={data.chart.days} values={data.chart.items} format={(v) => `${v} items`} />
              </div>
              {data.chart.money.slice(0, 1).map((m: any) => (
                <div key={m.currency} className="card p-4">
                  <div className="mb-3 text-sm font-semibold">Money per day in {m.currency} (last 14 days)</div>
                  <BarChart labels={data.chart.days} values={m.values} format={(v) => formatMoney(v, m.currency)} color="#10b981" />
                </div>
              ))}
              {data.chart.money.slice(1).map((m: any) => (
                <div key={m.currency} className="card p-4">
                  <div className="mb-3 text-sm font-semibold">Money per day in {m.currency}</div>
                  <BarChart labels={data.chart.days} values={m.values} format={(v) => formatMoney(v, m.currency)} color="#10b981" height={110} />
                </div>
              ))}
            </div>
          )}
          {data.map && (
            <div className="card p-4">
              <div className="mb-3 flex items-center justify-between text-sm font-semibold">Branches and items on the way<span className="text-xs font-normal text-slate-500">Orange lines = items on the way</span></div>
              <BranchMap branches={data.map.branches} routes={data.map.routes} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
