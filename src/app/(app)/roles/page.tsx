"use client";
import { useState } from "react";
import useSWR from "swr";
import { Plus, Lock, Trash2 } from "lucide-react";
import { api, fetcher, errorText, onlyChanged } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { NEEDS, withNeeds, ALWAYS_GIVABLE, COMPANY_PERMS } from "@/lib/permissions";
import {
  Badge,
  Button,
  Checkbox,
  Field,
  Input,
  PageHeader,
  Skeleton,
  SidePanel,
  Textarea,
  useToast,
  Confirm,
  Alert,
} from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as RolesGet } from "@/app/api/v1/roles/route";
import { many } from "@/lib/plural";

type Roles = ApiData<typeof RolesGet>;
/** A role from the list, or a new role (only the ticked permissions are known). */
type RoleDraft = Partial<Roles["roles"][number]> & { permissions: string[] };

export default function RolesPage() {
  const { data, mutate } = useSWR<ApiData<typeof RolesGet>>("/roles", fetcher);
  const [open, setOpen] = useState<RoleDraft | null>(null);
  return (
    <div>
      <PageHeader
        title="Roles"
        sub="A role is a list of things a worker may do. Tick what each role may do."
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen({ permissions: [] })}>
            Make a role
          </Button>
        }
      />
      {!data ? (
        <Skeleton />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.roles.map((r) => (
            <button key={r.id} onClick={() => setOpen(r)} className="card p-4 text-left transition hover:border-brand">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">{r.name}</span>
                {r.builtIn && <Badge color="blue">Ready-made</Badge>}
                {r.isSuperAdmin && <Lock className="h-3.5 w-3.5 text-slate-400" />}
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-slate-500">{r.description || "No description."}</p>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>{r.isSuperAdmin ? "Everything" : many(r.permissions.length, "permission")}</span>
                <span>{many(r._count.users, "worker")}</span>
                <span>{r.allBranches ? "All branches" : "Own branch"}</span>
              </div>
            </button>
          ))}
        </div>
      )}
      {open && data && (
        <RoleEditor
          role={open}
          groups={data.groups}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            mutate();
          }}
        />
      )}
    </div>
  );
}

function RoleEditor({
  role,
  groups,
  onClose,
  onSaved,
}: {
  role: RoleDraft;
  groups: Roles["groups"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useApp();
  const [f, setF] = useState({
    name: role.name ?? "",
    description: role.description ?? "",
    permissions: new Set<string>(role.permissions),
    allBranches: !!role.allBranches,
  });
  const [start] = useState(f);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  const toast = useToast();
  const mine = (p: string) => user.isSuperAdmin || user.permissions.includes(p) || ALWAYS_GIVABLE.includes(p);
  // A role that can do more than my own role is only for the super admin to change.
  const stronger =
    !user.isSuperAdmin &&
    !!role.id &&
    ((role.permissions ?? []).some((p) => !mine(p)) || (role.allBranches && !user.allBranches));
  const locked = role.isSuperAdmin || (role.key === "owner" && !user.isSuperAdmin) || stronger;
  // Ticking a permission also ticks what it needs. Taking one away also takes away what needs it.
  const flip = (p: string, v: boolean) => {
    let s = new Set(f.permissions);
    if (v) s = new Set(withNeeds([...s, p]));
    else {
      s.delete(p);
      let changed = true;
      while (changed) {
        changed = false;
        for (const x of [...s])
          if ((NEEDS[x] ?? []).some((n) => !s.has(n))) {
            s.delete(x);
            changed = true;
          }
      }
    }
    setF({ ...f, permissions: s });
  };
  const save = async () => {
    setBusy(true);
    try {
      const toBody = (x: typeof f) => ({ ...x, permissions: [...x.permissions].sort() });
      if (role.id) await api(`/roles/${role.id}`, { method: "PATCH", body: onlyChanged(toBody(f), toBody(start)) });
      else await api("/roles", { body: toBody(f) });
      toast.ok("Role saved.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api(`/roles/${role.id}`, { method: "DELETE" });
      toast.ok("Role removed.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
      setDel(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SidePanel
      open
      onClose={onClose}
      title={role.id ? role.name : "Make a role"}
      footer={
        !locked && (
          <>
            {role.id && !role.builtIn && (
              <Button
                variant="ghost"
                className="mr-auto text-red-600"
                icon={<Trash2 className="h-4 w-4" />}
                onClick={() => setDel(true)}
              >
                Remove
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={busy} onClick={save}>
              Save
            </Button>
          </>
        )
      }
    >
      {locked && (
        <Alert className="mb-4">
          {role.isSuperAdmin
            ? "The super admin can always do everything. This role cannot be changed."
            : stronger
              ? "This role can do more than your own role. Only the super admin can change it."
              : "Only the super admin can change the owner role."}
        </Alert>
      )}
      <div className="space-y-3">
        <Field label="Role name">
          <Input
            data-field="name"
            value={f.name}
            disabled={locked || role.builtIn}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
        </Field>
        <Field label="What is this role for?">
          <Textarea
            data-field="description"
            value={f.description}
            disabled={locked}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </Field>
        <Checkbox
          label={
            <>
              <b>Sees all branches</b>
              <span className="block text-xs text-slate-500">
                If not ticked, the worker sees only their own branch.
              </span>
            </>
          }
          checked={f.allBranches}
          disabled={locked || (!user.allBranches && !f.allBranches)}
          onChange={(v) =>
            setF({
              ...f,
              allBranches: v,
              permissions: v ? f.permissions : new Set([...f.permissions].filter((p) => !COMPANY_PERMS.includes(p))),
            })
          }
        />
        {f.allBranches && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Workers with this role must use an authenticator app to log in (a second code after the password).
          </p>
        )}
      </div>
      <div className="mt-6 space-y-5">
        {groups.map((g) => (
          <div key={g.group}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.group}</h2>
            <div className="grid gap-2">
              {g.perms.map((p) => (
                <Checkbox
                  key={p.key}
                  label={
                    <>
                      {p.label}
                      {COMPANY_PERMS.includes(p.key) && !f.allBranches && (
                        <span className="block text-xs text-slate-500">
                          Whole company: tick "Sees all branches" first.
                        </span>
                      )}
                    </>
                  }
                  checked={role.isSuperAdmin || f.permissions.has(p.key)}
                  disabled={
                    locked ||
                    (!mine(p.key) && !f.permissions.has(p.key)) ||
                    (COMPANY_PERMS.includes(p.key) && !f.allBranches && !f.permissions.has(p.key))
                  }
                  onChange={(v) => flip(p.key, v)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <Confirm
        open={del}
        danger
        title="Remove this role?"
        text="This cannot be undone."
        yes="Yes, remove"
        loading={busy}
        onNo={() => setDel(false)}
        onYes={remove}
      />
    </SidePanel>
  );
}
