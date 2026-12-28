"use client";
import { AddFirst } from "@/components/add-first";
import { PASSWORD_HINT } from "@/lib/password-hint";
import { useList } from "@/lib/use-list";
import { useAddress, useAddressSearch } from "@/lib/address";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import Link from "next/link";
import { Plus, Lock, Unlock, LogOut, KeyRound, UserX, UserCheck, ShieldOff } from "lucide-react";
import { api, fetcher, errorText, onlyChanged } from "@/lib/client";
import { useApp } from "@/components/app-context";
import {
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  SidePanel,
  Skeleton,
  useToast,
  Confirm,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { kindsFor } from "@/modules/email/kinds";
import { needsTwoStepRole, usablePermissions } from "@/lib/permissions";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as RolesGet } from "@/app/api/v1/roles/route";
import type { GET as UsersGet } from "@/app/api/v1/users/route";
import type { GET as UsersOneGet } from "@/app/api/v1/users/[id]/route";
import { many } from "@/lib/plural";
import { deviceName } from "@/lib/device";

export default function WorkersPage() {
  const { can, when } = useApp();
  const sp = useSearchParams();
  const search = useAddressSearch("q", 200);
  const { data, loading, mutate } = useList<ApiData<typeof UsersGet>>(`/users?q=${encodeURIComponent(search.ready)}`);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(sp.get("open"));
  const [role, setRole] = useAddress("role", "");
  const [status, setStatus] = useAddress("status", "");
  const roles = [...new Set<string>((data?.users ?? []).map((u) => u.role.name))].sort();
  const rows = data?.users.filter((u) => (!role || u.role.name === role) && (!status || workerStatus(u) === status));

  return (
    <div>
      <PageHeader
        title="Workers"
        sub="People who use the system. Each worker belongs to one branch."
        actions={
          <>
            {can("users.online") && (
              <Link
                href="/workers/online"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900"
              >
                <span className="h-2 w-2 rounded-full bg-green-500" />
                Online now
              </Link>
            )}
            {can("users.manage") && (
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => setAdding(true)}>
                Add worker
              </Button>
            )}
          </>
        }
      />
      <DataTable
        id="workers"
        rows={rows}
        loading={loading}
        search={{ value: search.text, onChange: search.setText, placeholder: "Search by name or phone" }}
        filters={
          <>
            <Select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
              <option value="">All roles</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="locked">Locked</option>
              <option value="off">Turned off</option>
            </Select>
          </>
        }
        activeFilters={(role ? 1 : 0) + (status ? 1 : 0)}
        onClearFilters={() => {
          setRole("");
          setStatus("");
        }}
        onRowClick={(u) => setOpenId(u.id)}
        selectedId={openId}
        empty={<Empty title="No workers found" />}
        short={(u) => ({
          line: `${u.role.name} · ${u.branch?.name ?? "All branches"}`,
          note: u.lastLoginAt ? when(u.lastLoginAt) : "Never logged in",
        })}
        columns={[
          {
            key: "name",
            label: "Name",
            mobile: "title",
            canHide: false,
            sort: (u) => u.name,
            render: (u) => (
              <span className="inline-flex items-center gap-1.5 font-medium">
                {u.name}
                {u.online && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-green-500"
                    title="Online now"
                    aria-label="Online now"
                    role="img"
                  />
                )}
              </span>
            ),
          },
          { key: "phone", label: "Phone", sort: (u) => u.phone, render: (u) => u.phone },
          { key: "role", label: "Role", sort: (u) => u.role.name, render: (u) => u.role.name },
          {
            key: "branch",
            label: "Branch",
            sort: (u) => (u.branch ? `${u.branch.name}, ${u.branch.city.name}` : ""),
            render: (u) => (u.branch ? `${u.branch.name}, ${u.branch.city.name}` : "All branches"),
          },
          {
            key: "last",
            label: "Last login",
            sort: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : null),
            render: (u) => (u.lastLoginAt ? when(u.lastLoginAt) : "Never"),
          },
          {
            key: "st",
            label: "Status",
            mobile: "sub",
            sort: (u) => workerStatus(u),
            render: (u) =>
              !u.active ? (
                <Badge color="gray" dot>
                  Turned off
                </Badge>
              ) : u.lockedAt ? (
                <Badge color="red">
                  <Lock className="h-3 w-3" /> Locked
                </Badge>
              ) : (
                <Badge color="green" dot>
                  Active
                </Badge>
              ),
          },
        ]}
      />
      {adding && (
        <WorkerForm
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            mutate();
          }}
        />
      )}
      {openId && <WorkerPanel id={openId} onClose={() => setOpenId(null)} onChanged={() => mutate()} />}
    </div>
  );
}

function workerStatus(u: { active: boolean; lockedAt: string | null }) {
  return !u.active ? "off" : u.lockedAt ? "locked" : "active";
}

function useRolesBranches() {
  const { data: r } = useSWR<ApiData<typeof RolesGet>>("/roles", fetcher);
  const { data: b } = useSWR<ApiData<typeof BranchesGet>>("/branches", fetcher);
  return { roles: r?.roles ?? [], branches: b?.branches ?? [], noBranch: !!b && !b.branches.length };
}

function WorkerForm({
  worker,
  onClose,
  onSaved,
}: {
  worker?: ApiData<typeof UsersOneGet>["user"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { roles, branches, noBranch } = useRolesBranches();
  const [f, setF] = useState({
    name: worker?.name ?? "",
    phone: worker?.phone ?? "",
    password: "",
    roleId: worker?.roleId ?? "",
    branchId: worker?.branchId ?? "",
    email: worker?.email ?? "",
  });
  const [start] = useState(f);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const role = roles.find((r) => r.id === f.roleId);
  const gets = role ? kindsFor({ ...role, permissions: usablePermissions(role) }) : [];
  const save = async () => {
    setBusy(true);
    try {
      const toBody = (x: typeof f) => ({ ...x, branchId: x.branchId || null });
      if (worker) await api(`/users/${worker.id}`, { method: "PATCH", body: onlyChanged(toBody(f), toBody(start)) });
      else await api("/users", { body: toBody(f) });
      toast.ok("Worker saved.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={worker ? "Change worker" : "Add worker"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {noBranch && (
          <AddFirst text="There is no branch yet. Most roles need a branch." link="Open Branches" href="/places" />
        )}
        <Field label="Full name">
          <Input data-field="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
        </Field>
        <Field label="Phone number" hint="The worker logs in with this phone.">
          <Input
            data-field="phone"
            type="tel"
            value={f.phone}
            onChange={(e) => setF({ ...f, phone: e.target.value })}
            placeholder="0911 223 344"
          />
        </Field>
        {!worker && (
          <Field label="First password" hint={`${PASSWORD_HINT} The worker can change it later.`}>
            <Input
              data-field="password"
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
            />
          </Field>
        )}
        <Field label="Role">
          <Select data-field="roleId" value={f.roleId} onChange={(e) => setF({ ...f, roleId: e.target.value })}>
            <option value="">— Pick a role —</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Branch"
          hint={
            role?.allBranches
              ? "This role sees all branches. A branch is not needed."
              : "Each worker belongs to one branch only."
          }
        >
          <Select data-field="branchId" value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>
            <option value="">{role?.allBranches ? "— No branch (all) —" : "— Pick a branch —"}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}, {b.city.name}
              </option>
            ))}
          </Select>
        </Field>
        {/* Counter workers and drivers get no emails, so they are not asked. An address that is there can be taken away. */}
        {(gets.length > 0 || start.email) && (
          <Field
            label="Email address (you can leave it empty)"
            hint={
              gets.length
                ? `Gets by email: ${gets.map((k) => k.label).join(", ")}. Check the address well: the emails hold money numbers.`
                : "This role gets no emails."
            }
          >
            <Input
              data-field="email"
              type="email"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
              placeholder="name@company.com"
              autoComplete="off"
            />
          </Field>
        )}
      </div>
    </Modal>
  );
}

function WorkerPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data, mutate } = useSWR<ApiData<typeof UsersOneGet>>(`/users/${id}`, fetcher);
  const { can, date, user: me } = useApp();
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const [pw, setPw] = useState(false);
  const [confirm, setConfirm] = useState<null | "off" | "logout" | "app">(null);
  const [busy, setBusy] = useState(false);
  const u = data?.user;
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast.ok(msg);
      mutate();
      onChanged();
      setConfirm(null);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SidePanel open onClose={onClose} title={u?.name ?? "Worker"}>
      {!u ? (
        <Skeleton rows={4} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge color="blue">{u.role.name}</Badge>
            {u.branch && <Badge>{u.branch.name}</Badge>}
            {!u.active ? (
              <Badge>Turned off</Badge>
            ) : u.lockedAt ? (
              <Badge color="red">Locked</Badge>
            ) : (
              <Badge color="green">Active</Badge>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Phone</dt>
              <dd>{u.phone}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Last login</dt>
              <dd>{u.lastLoginAt ? date(u.lastLoginAt, true) : "Never"}</dd>
            </div>
            {u.email && (
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">Email</dt>
                <dd className="break-words">{u.email}</dd>
              </div>
            )}
            {needsTwoStepRole(u.role) && (
              <div>
                <dt className="text-xs text-slate-500">Authenticator app</dt>
                <dd>{u.totpOnAt ? `On since ${date(u.totpOnAt)}` : "Not set up yet"}</dd>
              </div>
            )}
          </dl>
          <div className="flex flex-wrap gap-2">
            {can("users.manage") && (
              <Button variant="secondary" size="sm" onClick={() => setEdit(true)}>
                Change details
              </Button>
            )}
            {u.lockedAt && can("users.unlock") && (
              <Button
                size="sm"
                icon={<Unlock className="h-3.5 w-3.5" />}
                loading={busy}
                onClick={() => act(() => api(`/users/${id}/unlock`, { method: "POST" }), "Account unlocked.")}
              >
                Unlock
              </Button>
            )}
            {can("users.manage") && u.id !== me.id && (
              <Button
                variant="secondary"
                size="sm"
                icon={<KeyRound className="h-3.5 w-3.5" />}
                onClick={() => setPw(true)}
              >
                Set new password
              </Button>
            )}
            {me.isSuperAdmin && u.id !== me.id && u.totpOnAt && (
              <Button
                variant="secondary"
                size="sm"
                icon={<ShieldOff className="h-3.5 w-3.5" />}
                onClick={() => setConfirm("app")}
              >
                Reset authenticator app
              </Button>
            )}
            {can("users.logoutAll") && (
              <Button
                variant="secondary"
                size="sm"
                icon={<LogOut className="h-3.5 w-3.5" />}
                onClick={() => setConfirm("logout")}
              >
                Log out of all devices
              </Button>
            )}
            {can("users.manage") &&
              u.id !== me.id &&
              (u.active ? (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<UserX className="h-3.5 w-3.5" />}
                  onClick={() => setConfirm("off")}
                >
                  Turn off (left company)
                </Button>
              ) : (
                <Button
                  size="sm"
                  icon={<UserCheck className="h-3.5 w-3.5" />}
                  onClick={() =>
                    act(() => api(`/users/${id}`, { method: "PATCH", body: { active: true } }), "Account turned on.")
                  }
                >
                  Turn on again
                </Button>
              ))}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Logged in on {many(u.sessions.length, "device")}</h3>
            <div className="space-y-1">
              {u.sessions.map((s) => (
                <div key={s.id} className="rounded-lg border border-slate-200 p-2 text-xs dark:border-slate-800">
                  <div className="truncate">{deviceName(s.userAgent)}</div>
                  <div className="text-slate-500">
                    Last used {date(s.lastSeenAt, true)} {s.ip && `· ${s.ip}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {edit && u && (
        <WorkerForm
          worker={u}
          onClose={() => setEdit(false)}
          onSaved={() => {
            setEdit(false);
            mutate();
            onChanged();
          }}
        />
      )}
      {pw && <SetPassword id={id} onClose={() => setPw(false)} />}
      <Confirm
        open={confirm === "off"}
        danger
        title="Turn off this account?"
        text="The worker cannot log in any more. All their history stays saved. You can turn it on again later."
        yes="Yes, turn off"
        loading={busy}
        onNo={() => setConfirm(null)}
        onYes={() =>
          act(() => api(`/users/${id}`, { method: "PATCH", body: { active: false } }), "Account turned off.")
        }
      />
      <Confirm
        open={confirm === "app"}
        danger
        title="Reset the authenticator app?"
        text="Do this only if the phone is lost or changed. The person is logged out now. At the next login they set up the app again and get new backup codes."
        yes="Yes, reset"
        loading={busy}
        onNo={() => setConfirm(null)}
        onYes={() => act(() => api(`/users/${id}/2fa-reset`, { method: "POST" }), "Authenticator app reset.")}
      />
      <Confirm
        open={confirm === "logout"}
        title="Log out of all devices?"
        text="The worker must log in again on every phone and computer."
        yes="Yes, log out"
        loading={busy}
        onNo={() => setConfirm(null)}
        onYes={() => act(() => api(`/users/${id}/logout-all`, { method: "POST" }), "Logged out of all devices.")}
      />
    </SidePanel>
  );
}

function SetPassword({ id, onClose }: { id: string; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title="Set a new password"
      cancel
      footer={
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/users/${id}/password`, { body: { password } });
              toast.ok("New password saved. The worker must log in again.");
              onClose();
            } catch (e) {
              toast.error(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </Button>
      }
    >
      <Field label="New password" hint={`${PASSWORD_HINT} Tell it to the worker.`}>
        <Input data-field="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
      </Field>
    </Modal>
  );
}
