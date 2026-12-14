"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { PlaneLanding, Volume2, VolumeX, ScanLine } from "lucide-react";
import { fetcher } from "@/lib/client";
import { beep } from "@/lib/sound";
import { useApp } from "@/components/app-context";
import { BATCH_STATUS } from "@/lib/status";
import { Badge, Button, Empty, PageHeader, Select, Skeleton, useToast } from "@/components/ui";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";

export default function IncomingPage() {
  const { user, date } = useApp();
  const [branchId, setBranchId] = useState(user.branchId ?? "");
  const { data: br } = useSWR(user.allBranches ? "/branches" : null, fetcher);
  const { data } = useSWR(branchId || !user.allBranches ? `/incoming?branchId=${branchId}` : null, fetcher, { refreshInterval: 20_000 });
  const [sound, setSound] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const toast = useToast();

  // Live sound and pop-up when new items start coming.
  useEffect(() => {
    if (!data) return;
    const moving = data.shipments.filter((s: any) => s.status !== "IN_BATCH");
    const ids = new Set<string>(moving.map((s: any) => s.id));
    if (seen.current) {
      const fresh = [...ids].filter((i) => !seen.current!.has(i));
      if (fresh.length) {
        if (sound) beep("alert");
        toast.info(`${fresh.length} new item(s) are coming to your branch.`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("New items coming", { body: `${fresh.length} new item(s) are on the way to your branch.` });
      }
    }
    seen.current = ids;
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = new Map<string, { batch: any; items: any[] }>();
  for (const s of data?.shipments ?? []) {
    const k = s.batch?.id ?? "none";
    const g = groups.get(k) ?? { batch: s.batch, items: [] };
    g.items.push(s);
    groups.set(k, g);
  }

  return (
    <div>
      <PageHeader title="Coming to my branch" sub="Items on the way to your branch. This page checks for new items every 20 seconds." actions={<>
        <Button variant="secondary" icon={sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />} onClick={() => { setSound(!sound); if (!sound) beep("ok"); if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission(); }}>{sound ? "Sound ON" : "Sound OFF"}</Button>
        <Link href="/scan"><Button icon={<ScanLine className="h-4 w-4" />}>Scan in</Button></Link>
      </>} />
      {user.allBranches && (
        <Select className="mb-3 w-72" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          <option value="">— Pick a branch —</option>
          {br?.branches?.map((b: any) => <option key={b.id} value={b.id}>{b.name}, {b.city.name}</option>)}
        </Select>
      )}
      {!data ? <Skeleton /> : data.shipments.length === 0 ? <div className="card"><Empty icon={<PlaneLanding className="h-8 w-8" />} title="Nothing on the way" text="New items will show here, with a sound." /></div> : (
        <div className="space-y-4">
          {[...groups.values()].map((g) => (
            <div key={g.batch?.id ?? "none"} className="card">
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <span className="font-mono font-semibold">{g.batch?.code ?? "No batch"}</span>
                {g.batch && <Badge color={BATCH_STATUS[g.batch.status].color}>{BATCH_STATUS[g.batch.status].label}</Badge>}
                {g.batch?.flightNumber && <span className="text-sm text-slate-500">Flight {g.batch.flightNumber}</span>}
                <span className="ml-auto text-sm text-slate-500">{g.items.length} item(s) · {g.items.reduce((t: number, s: any) => t + s.boxes.length, 0)} box(es)</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {g.items.map((s: any) => (
                  <button key={s.id} onClick={() => setOpenId(s.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <span className="font-mono font-semibold">{s.code}</span>
                    <span className="text-slate-500">from {s.originBranch.name}, {s.originBranch.city.name}</span>
                    <span>{s.receiver.name}</span>
                    <span className="text-xs text-slate-500">{s.boxes.filter((b: any) => b.branchInAt).length}/{s.boxes.length} in</span>
                    <span className="ml-auto"><StatusBadge status={s.status} /></span>
                    <span className="w-full text-xs text-slate-400 sm:w-auto">{date(s.createdAt)}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
