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
import { DataTable } from "@/components/data-table";
import { ShipmentPanel, StatusBadge } from "@/modules/shipments/detail";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as IncomingGet } from "@/app/api/v1/incoming/route";

type Item = ApiData<typeof IncomingGet>["shipments"][number];

export default function IncomingPage() {
  const { user, date } = useApp();
  const [branchId, setBranchId] = useState(user.branchId ?? "");
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  const { data } = useSWR<ApiData<typeof IncomingGet>>(
    branchId || !user.allBranches ? `/incoming?branchId=${branchId}` : null,
    fetcher,
    { refreshInterval: 20_000 },
  );
  const [sound, setSound] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [batch, setBatch] = useState("");
  const seen = useRef<Set<string> | null>(null);
  const toast = useToast();

  // Live sound and pop-up when new items start coming.
  useEffect(() => {
    if (!data) return;
    const moving = data.shipments.filter((s) => s.status !== "IN_BATCH");
    const ids = new Set<string>(moving.map((s) => s.id));
    if (seen.current) {
      const fresh = [...ids].filter((i) => !seen.current!.has(i));
      if (fresh.length) {
        if (sound) beep("alert");
        toast.info(`${fresh.length} new item(s) are coming to your branch.`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted")
          new Notification("New items coming", { body: `${fresh.length} new item(s) are on the way to your branch.` });
      }
    }
    seen.current = ids;
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = new Map<string, { batch: Item["batch"]; items: Item[] }>();
  for (const s of data?.shipments ?? []) {
    const k = s.batch?.id ?? "none";
    const g = groups.get(k) ?? { batch: s.batch, items: [] };
    g.items.push(s);
    groups.set(k, g);
  }

  return (
    <div>
      <PageHeader
        title="Coming to my branch"
        sub="Items on the way to your branch. This page checks for new items every 20 seconds."
        actions={
          <>
            <Button
              variant="secondary"
              icon={sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              onClick={() => {
                setSound(!sound);
                if (!sound) beep("ok");
                if (typeof Notification !== "undefined" && Notification.permission === "default")
                  Notification.requestPermission();
              }}
            >
              {sound ? "Sound ON" : "Sound OFF"}
            </Button>
            <Link href="/scan">
              <Button icon={<ScanLine className="h-4 w-4" />}>Scan in</Button>
            </Link>
          </>
        }
      />
      {user.allBranches && (
        <Select className="mb-3 w-72" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          <option value="">— Pick a branch —</option>
          {br?.branches?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}, {b.city.name}
            </option>
          ))}
        </Select>
      )}
      {user.allBranches && !branchId && (
        <div className="card">
          <Empty
            icon={<PlaneLanding className="h-8 w-8" />}
            title="Pick a branch"
            text="Pick a branch above to see the items coming to it."
          />
        </div>
      )}
      {(branchId || !user.allBranches) && (
        <DataTable
          id="incoming"
          rows={data?.shipments.filter((s) => !batch || (s.batch?.id ?? "none") === batch)}
          search={{ placeholder: "Code, receiver or branch" }}
          filters={
            <Select value={batch} onChange={(e) => setBatch(e.target.value)} aria-label="Batch">
              <option value="">All batches</option>
              {[...groups.values()].map((g) => (
                <option key={g.batch?.id ?? "none"} value={g.batch?.id ?? "none"}>
                  {g.batch?.code ?? "No batch"} ({g.items.length})
                </option>
              ))}
            </Select>
          }
          activeFilters={batch ? 1 : 0}
          onClearFilters={() => setBatch("")}
          defaultSort={{ key: "batch", dir: "asc" }}
          onRowClick={(s) => setOpenId(s.id)}
          empty={
            <Empty
              icon={<PlaneLanding className="h-8 w-8" />}
              title="Nothing on the way"
              text="New items will show here, with a sound."
            />
          }
          columns={[
            {
              key: "code",
              label: "Code",
              mobile: "title",
              canHide: false,
              sort: (s) => s.code,
              text: (s) =>
                `${s.code} ${s.receiver.name} ${s.originBranch.name} ${s.originBranch.city.name} ${s.batch?.code ?? ""}`,
              render: (s) => <span className="whitespace-nowrap font-mono font-semibold text-brand">{s.code}</span>,
            },
            {
              key: "batch",
              label: "Batch",
              sort: (s) => s.batch?.code ?? "",
              render: (s) =>
                s.batch ? (
                  <span className="whitespace-nowrap">
                    <span className="font-mono">{s.batch.code}</span>{" "}
                    <Badge color={BATCH_STATUS[s.batch.status].color}>{BATCH_STATUS[s.batch.status].label}</Badge>
                    {s.batch.flightNumber && (
                      <span className="ml-1 text-xs text-slate-500">{s.batch.flightNumber}</span>
                    )}
                  </span>
                ) : (
                  "No batch"
                ),
            },
            {
              key: "from",
              label: "From",
              sort: (s) => s.originBranch.name,
              render: (s) => `${s.originBranch.name}, ${s.originBranch.city.name}`,
            },
            { key: "receiver", label: "Receiver", sort: (s) => s.receiver.name, render: (s) => s.receiver.name },
            {
              key: "in",
              label: "Boxes in",
              sort: (s) => s.boxes.filter((b) => b.branchInAt).length / (s.boxes.length || 1),
              render: (s) => `${s.boxes.filter((b) => b.branchInAt).length}/${s.boxes.length}`,
            },
            {
              key: "saved",
              label: "Saved",
              sort: (s) => new Date(s.createdAt).getTime(),
              render: (s) => <span className="whitespace-nowrap">{date(s.createdAt)}</span>,
            },
            {
              key: "status",
              label: "Step",
              mobile: "sub",
              sort: (s) => s.status,
              render: (s) => <StatusBadge status={s.status} />,
            },
          ]}
        />
      )}
      {openId && <ShipmentPanel id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
