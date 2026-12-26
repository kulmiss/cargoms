"use client";
import { useAddress } from "@/lib/address";
import Link from "next/link";
import { api, errorText } from "@/lib/client";
import { useCanOpen } from "@/components/can-open";
import { useApp } from "@/components/app-context";
import { Badge, Button, Empty, PageHeader, Select, clsx, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { useServerTable } from "@/lib/use-server-table";
import type { ApiData } from "@/lib/api-types";
import type { GET } from "@/app/api/v1/alerts/route";

type AlertList = Extract<ApiData<typeof GET>, { alerts: unknown }>;
type AlertRow = AlertList["alerts"][number];

export default function AlertsPage() {
  const { date, when } = useApp();
  const canOpen = useCanOpen();
  const [level, setLevel] = useAddress("kind", "");
  const [unread, setUnread] = useAddress("unread", "", ["", "1"]);
  const list = useServerTable<AlertList>("alerts", "/alerts", { level, unread });
  const { data, mutate } = list;
  const toast = useToast();
  const openLink = (a: AlertRow) =>
    a.link &&
    canOpen(a.link) && (
      <Link
        href={a.link}
        prefetch={false}
        onClick={() => void api(`/alerts/${a.id}`, { method: "POST" }).catch(() => {})}
        className="tap -my-1.5 inline-block py-1.5 pr-4 text-sm font-medium text-brand hover:underline"
      >
        Open
      </Link>
    );
  return (
    <div>
      <PageHeader
        title="Alerts"
        sub="Late items, failed messages, Watchdog warnings and more."
        actions={
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await api("/alerts", { method: "POST" });
                mutate();
              } catch (e) {
                toast.error(errorText(e));
              }
            }}
          >
            Mark all as read
          </Button>
        }
      />
      <DataTable
        id="alerts"
        rows={data?.alerts}
        state={list.state}
        server={list.server}
        search={{ ...list.search, placeholder: "Search alerts" }}
        filters={
          <>
            <Select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Kind">
              <option value="">All kinds</option>
              <option value="danger">Red (danger)</option>
              <option value="warn">Yellow (warning)</option>
              <option value="info">Blue (news)</option>
            </Select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!unread}
                onChange={(e) => setUnread(e.target.checked ? "1" : "")}
                className="h-4 w-4 accent-[var(--brand)]"
              />{" "}
              Not read only
            </label>
          </>
        }
        activeFilters={(level ? 1 : 0) + (unread ? 1 : 0)}
        onClearFilters={() => {
          setLevel("");
          setUnread("");
        }}
        empty={<Empty title="No alerts" text="All is good." />}
        // The dot and the bold title already say what is new, so the short row has no "New" badge.
        short={(a) => ({ line: when(a.createdAt), note: openLink(a), badges: false })}
        columns={[
          {
            key: "title",
            label: "Alert",
            mobile: "title",
            canHide: false,
            sort: true,
            text: (a) => `${a.title} ${a.body ?? ""}`,
            render: (a) => (
              <span className="flex items-start gap-2.5">
                <span
                  className={clsx(
                    "mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full",
                    a.level === "danger" ? "bg-red-500" : a.level === "warn" ? "bg-amber-500" : "bg-blue-500",
                  )}
                />
                <span className="min-w-0">
                  <span className={clsx("block", !a.read && "font-semibold")}>{a.title}</span>
                  {a.body && <span className="block text-xs text-slate-500">{a.body}</span>}
                </span>
              </span>
            ),
          },
          {
            key: "when",
            label: "When",
            sort: true,
            render: (a) => (
              <span className="whitespace-nowrap text-slate-500" title={date(a.createdAt, true)}>
                {when(a.createdAt)}
              </span>
            ),
          },
          {
            key: "read",
            label: "Read",
            mobile: "sub",
            render: (a) =>
              a.read ? (
                <Badge>Read</Badge>
              ) : (
                <Badge color="blue" dot>
                  New
                </Badge>
              ),
          },
          {
            key: "open",
            label: "",
            render: openLink,
          },
        ]}
      />
    </div>
  );
}
