"use client";
import { useAddress } from "@/lib/address";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { ago } from "@/lib/ago";
import { useApp } from "@/components/app-context";
import { Badge, Button, Confirm, Empty, PageHeader, Select, useToast } from "@/components/ui";
import { DataTable } from "@/components/data-table";

type Row = {
  id: string;
  loggedInAt: string;
  lastSeenAt: string;
  online: boolean;
  device: string;
  phone: boolean;
  ip: string;
  me: boolean;
  canLogOut: boolean;
  user: { id: string; name: string; phone: string; role: string; branch: string | null };
};

export default function OnlineNowPage() {
  const { date } = useApp();
  const router = useRouter();
  const toast = useToast();
  // Silent refresh every 30 seconds: the old list stays on the screen while the new one loads (no blink, no spinner).
  const { data, mutate } = useSWR<{ sessions: Row[]; onlineMinutes: number }>("/sessions/online", fetcher, {
    refreshInterval: 30_000,
    keepPreviousData: true,
  });
  // "3 min ago" must keep counting even between two refreshes.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [data]);
  const [show, setShow] = useAddress<"" | "online">("show", "", ["", "online"]);
  const [out, setOut] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);

  const all = data?.sessions;
  const rows = all?.filter((s) => !show || s.online);
  const onlinePeople = new Set(all?.filter((s) => s.online).map((s) => s.user.id)).size;
  const loggedInPeople = new Set(all?.map((s) => s.user.id)).size;

  const logOut = async () => {
    if (!out) return;
    setBusy(true);
    try {
      await api(`/sessions/${out.id}`, { method: "DELETE" });
      toast.ok(`${out.user.name} is logged out of this device.`);
      setOut(null);
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Online now"
        sub={`Workers who are logged in. "Online now" means they used the system in the last ${data?.onlineMinutes ?? 5} minutes. This list updates by itself.`}
        actions={
          <Link href="/workers" className="tap text-sm font-medium text-brand">
            All workers
          </Link>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="card p-4">
          <div className="text-xs text-slate-500">Online now</div>
          <div className="mt-1 flex items-center gap-2 text-2xl font-semibold" data-testid="online-count">
            <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
            {all ? onlinePeople : "–"}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Logged in</div>
          <div className="mt-1 text-2xl font-semibold" data-testid="logged-in-count">
            {all ? loggedInPeople : "–"}
          </div>
        </div>
      </div>
      <DataTable
        id="online-now"
        rows={rows}
        search={{ placeholder: "Search by name, phone or branch" }}
        filters={
          <Select value={show} onChange={(e) => setShow(e.target.value as "" | "online")} aria-label="Show">
            <option value="">Everyone logged in</option>
            <option value="online">Only online now</option>
          </Select>
        }
        activeFilters={show ? 1 : 0}
        onClearFilters={() => setShow("")}
        onRowClick={(s) => router.push(`/workers?open=${s.user.id}`)}
        empty={<Empty title="Nobody is logged in" text="When workers log in, you see them here." />}
        columns={[
          {
            key: "name",
            label: "Name",
            mobile: "title",
            canHide: false,
            sort: (s) => s.user.name,
            text: (s) => `${s.user.name} ${s.user.phone}`,
            render: (s) => (
              <span className="font-medium">
                {s.user.name}
                {s.me && <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>}
              </span>
            ),
          },
          {
            key: "st",
            label: "Status",
            mobile: "sub",
            sort: (s) => (s.online ? 0 : 1),
            render: (s) =>
              s.online ? (
                <Badge color="green" dot>
                  Online now
                </Badge>
              ) : (
                <Badge color="gray">Logged in</Badge>
              ),
          },
          {
            key: "role",
            label: "Role",
            sort: (s) => s.user.role,
            text: (s) => s.user.role,
            render: (s) => s.user.role,
          },
          {
            key: "branch",
            label: "Branch",
            sort: (s) => s.user.branch ?? "",
            text: (s) => s.user.branch,
            render: (s) => s.user.branch ?? "All branches",
          },
          { key: "device", label: "Device", sort: (s) => s.device, render: (s) => s.device },
          { key: "ip", label: "IP address", hidden: true, render: (s) => s.ip || "–" },
          {
            key: "seen",
            label: "Last seen",
            mobile: true,
            sort: (s) => -new Date(s.lastSeenAt).getTime(),
            render: (s) => <span title={date(s.lastSeenAt, true)}>{ago(s.lastSeenAt, now)}</span>,
          },
          {
            key: "in",
            label: "Logged in at",
            mobile: false,
            sort: (s) => -new Date(s.loggedInAt).getTime(),
            render: (s) => date(s.loggedInAt, true),
          },
          {
            key: "act",
            label: "",
            mobile: true,
            render: (s) =>
              s.canLogOut ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="whitespace-nowrap"
                  icon={<LogOut className="h-3.5 w-3.5" />}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOut(s);
                  }}
                >
                  Log out
                </Button>
              ) : null,
          },
        ]}
      />
      <Confirm
        open={!!out}
        title={`Log out ${out?.user.name ?? ""}?`}
        text={`They are logged out of this one device (${out?.device ?? ""}). They can log in again with their password. To stop them for good, turn off the account on the Workers page.`}
        yes="Yes, log out"
        loading={busy}
        onNo={() => setOut(null)}
        onYes={logOut}
      />
    </div>
  );
}
