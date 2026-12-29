"use client";
import { DateBox } from "@/components/date-box";
import { datesProblem } from "@/lib/dates";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import useSWR from "swr";
import { History } from "lucide-react";
import { fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Badge, Button, Empty, Field, PageHeader, Select, SidePanel } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { useServerTable } from "@/lib/use-server-table";
import type { ApiData } from "@/lib/api-types";
import type { GET as ActivityGet } from "@/app/api/v1/activity/route";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import { actionName, activityText } from "@/lib/activity-names";
import { changedLines } from "@/lib/activity-values";

type Entry = ApiData<typeof ActivityGet>["items"][number];

const ACTIONS = [
  ["", "All actions"],
  ["login", "Logins"],
  ["logout", "Log outs"],
  ["password", "Passwords"],
  ["shipment", "Shipments"],
  ["loyalty", "Loyalty"],
  ["payment.", "Payments"],
  ["payment_type", "Payment types"],
  ["batch", "Flight batches"],
  ["scan", "Scans"],
  ["pickup", "Pick ups"],
  ["driver", "Driver reports"],
  ["moneycheck", "Money checks"],
  ["money_out", "Money out"],
  ["supply", "Supplies"],
  ["customer", "Customers"],
  ["request", "Refunds and returns"],
  ["damage", "Damage"],
  ["box", "Lost boxes"],
  ["user", "Workers"],
  ["role", "Roles"],
  ["branch", "Branches"],
  ["city", "Cities"],
  ["country", "Countries"],
  ["price", "Prices"],
  ["settings", "Settings"],
  ["feature", "Feature switches"],
  ["message", "Messages"],
  ["alert", "Test alerts"],
  ["report", "Reports"],
  ["system", "Updates and backups"],
];

export default function ActivityPage() {
  const { user, date, when, dayText } = useApp();
  const sp = useSearchParams();
  const router = useRouter();
  const [action, setAction] = useAddress("action", "");
  const only = { userId: sp.get("userId") ?? "", entityId: sp.get("entityId") ?? "" };
  const [branchId, setBranchId] = useAddress("branchId", "");
  const [from, setFrom] = useAddress("from", "");
  const [to, setTo] = useAddress("to", "");
  const [open, setOpen] = useState<Entry | null>(null);
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  // One page at a time from the server, with Next and Previous.
  const list = useServerTable<ApiData<typeof ActivityGet>>("activity", "/activity", {
    action,
    branchId,
    from,
    to,
    ...(only.userId ? { userId: only.userId } : {}),
    ...(only.entityId ? { entityId: only.entityId } : {}),
  });

  return (
    <div>
      <PageHeader
        title="Activity Log"
        sub={`Who did what, and when. Nobody can change or delete it.${user.allBranches ? "" : " You see your branch only."}`}
      />
      {(only.userId || only.entityId) && (
        <div className="mb-3 flex items-center gap-2 text-sm">
          <Badge color="blue">{only.userId ? "Showing one person only" : "Showing one record only"}</Badge>
          <Button size="sm" variant="ghost" onClick={() => router.push("/activity")}>
            Show all
          </Button>
        </div>
      )}
      <DataTable
        id="activity"
        rows={list.data?.items}
        state={list.state}
        server={list.server}
        search={{ ...list.search, placeholder: "Search text or name" }}
        filters={
          <>
            <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Action">
              {ACTIONS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
            {user.allBranches && (
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
                <option value="">All branches</option>
                {br?.branches?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}, {b.city.name}
                  </option>
                ))}
              </Select>
            )}
            <Field label="From date">
              <DateBox value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To date" error={datesProblem(from, to)}>
              <DateBox value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </>
        }
        activeFilters={(action ? 1 : 0) + (branchId ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0)}
        onClearFilters={() => {
          setAction("");
          setBranchId("");
          setFrom("");
          setTo("");
        }}
        onRowClick={(a) => setOpen(a)}
        empty={<Empty title="Nothing found" />}
        short={(a) => ({
          line: activityText(a.summary, dayText),
          note: when(a.at),
        })}
        columns={[
          {
            key: "at",
            label: "When",
            sort: true,
            render: (a) => (
              <span className="whitespace-nowrap text-xs text-slate-500" title={date(a.at, true)}>
                {when(a.at)}
              </span>
            ),
          },
          {
            key: "action",
            label: "Action",
            mobile: "sub",
            sort: true,
            render: (a) => (
              <Badge
                color={
                  a.action.includes("wrong") || a.action.includes("locked") || a.action.includes("cancel")
                    ? "red"
                    : "gray"
                }
              >
                {actionName(a.action)}
              </Badge>
            ),
          },
          {
            key: "who",
            label: "Who",
            mobile: "title",
            sort: true,
            render: (a) => <span className="whitespace-nowrap font-medium">{a.userName}</span>,
          },
          {
            key: "what",
            label: "What",
            canHide: false,
            wide: true,
            render: (a) => (
              <span className="line-clamp-2 text-slate-600 dark:text-slate-300">
                {activityText(a.summary, dayText)}
              </span>
            ),
          },
        ]}
      />
      <SidePanel open={!!open} onClose={() => setOpen(null)} title="Activity details">
        {open && (
          <div className="space-y-3 text-sm">
            <Field label="When">{date(open.at, true)}</Field>
            <Field label="Who">{open.userName}</Field>
            <Field label="What">
              <Badge>{actionName(open.action)}</Badge> {activityText(open.summary, dayText)}
            </Field>
            {open.ip && <Field label="Internet address (IP)">{open.ip}</Field>}
            <Changes entry={open} />
            {open.entityId && open.entityId !== only.entityId && (
              <Button
                variant="secondary"
                size="sm"
                icon={<History className="h-4 w-4" />}
                onClick={() => {
                  setOpen(null);
                  router.push(`/activity?entityId=${encodeURIComponent(open.entityId)}`);
                }}
              >
                See everything that happened to this
              </Button>
            )}
          </div>
        )}
      </SidePanel>
    </div>
  );
}

/** What changed, in easy words: one line for each thing. */
function Changes({ entry }: { entry: Entry }) {
  const { date } = useApp();
  const lines = changedLines(entry.before, entry.after, (d) => date(d, true));
  if (!lines.length) return null;
  const both = lines.some((l) => l.before !== null) && lines.some((l) => l.after !== null);
  return (
    <div>
      <span className="label">{both ? "What changed" : "Details"}</span>
      <dl className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {lines.map((l) => (
          <div key={l.name} className="p-2.5">
            <dt className="text-xs text-slate-500">{l.name}</dt>
            <dd className="whitespace-pre-line break-words">
              {both && l.before !== null && (
                <span className="block text-slate-500">
                  <span className="text-xs">Before:</span> {l.before}
                </span>
              )}
              {(l.after ?? (both ? null : l.before)) !== null && (
                <span className="block font-medium">
                  {both && <span className="text-xs font-normal text-slate-500">Now: </span>}
                  {l.after ?? l.before}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
