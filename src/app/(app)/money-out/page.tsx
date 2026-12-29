"use client";
import { AddFirst } from "@/components/add-first";
import { useList } from "@/lib/use-list";
import { useAddress } from "@/lib/address";
import { useState } from "react";
import useSWR from "swr";
import { Banknote, Image as ImageIcon, Plus } from "lucide-react";
import { api, fetcher, errorText, photoGoing, PHOTO_WAIT } from "@/lib/client";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { useApp } from "@/components/app-context";
import { dayKey, moveDay } from "@/lib/dates";
import { BAD_NUMBER, typedNumber, formatMoney } from "@/lib/money";
import {
  Alert,
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  clsx,
  useToast,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { PhotoPick } from "@/modules/shipments/new/photo-pick";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { GET as PaymentTypesGet } from "@/app/api/v1/payment-types/route";
import type { GET as MoneyOutGet } from "@/app/api/v1/money-out/route";

type Row = ApiData<typeof MoneyOutGet>["rows"][number];

const DAYS = [
  { key: "1", label: "Today" },
  { key: "7", label: "Last 7 days" },
  { key: "30", label: "Last 30 days" },
  { key: "90", label: "Last 3 months" },
  { key: "365", label: "Last year" },
];

export default function MoneyOutPage() {
  const { user, can, date, when } = useApp();
  const [branchId, setBranchId] = useAddress("branchId", "");
  const [days, setDays] = useAddress(
    "days",
    "30",
    DAYS.map((d) => d.key),
  );
  const [add, setAdd] = useState(false);
  const [remove, setRemove] = useState<Row | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>("/branches", fetcher);
  const qs = new URLSearchParams({
    from: moveDay(dayKey(new Date(), user.timeZone), 1 - Number(days)),
    ...(branchId ? { branchId } : {}),
  });
  const { data, loading, mutate } = useList<ApiData<typeof MoneyOutGet>>(`/money-out?${qs}`);
  type Line = NonNullable<typeof data>["rows"][number];
  const amount = (r: Line) => (
    <span className={clsx("whitespace-nowrap font-medium", r.removedAt && "text-slate-500 line-through")}>
      {formatMoney(r.amount, r.currency)}
    </span>
  );
  const rowButtons = (r: Line) => (
    <div className="flex justify-end gap-1">
      {r.photoUrl && (
        <Button size="sm" variant="ghost" icon={<ImageIcon className="h-4 w-4" />} onClick={() => setPhoto(r.photoUrl)}>
          Photo
        </Button>
      )}
      {r.canRemove && (
        <Button size="sm" variant="ghost" onClick={() => setRemove(r)}>
          Remove
        </Button>
      )}
    </div>
  );
  return (
    <div>
      <PageHeader
        title="Money out"
        sub="Write here every cost you pay, and the cash you take to the bank."
        actions={
          can("moneyout.add") && (
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setAdd(true)}>
              Add money out
            </Button>
          )
        }
      />
      {data && data.totals.length > 0 && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="money-out-totals">
          {data.totals.map((t) => (
            <div key={t.currency} className="card p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Costs</span>
                <b>{formatMoney(t.cost, t.currency)}</b>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-slate-500">To the bank</span>
                <b>{formatMoney(t.bank, t.currency)}</b>
              </div>
            </div>
          ))}
        </div>
      )}
      {data?.more && (
        <Alert className="mb-3">
          Only the newest 500 lines are shown. The totals count all lines. Pick fewer days.
        </Alert>
      )}
      <DataTable
        id="money-out"
        loading={loading}
        rows={data?.rows}
        search={{ placeholder: "What, person or branch" }}
        filters={
          <>
            <Select value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days">
              {DAYS.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </Select>
            {user.allBranches && (
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Branch">
                <option value="">All branches</option>
                {br?.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}, {b.city.name}
                  </option>
                ))}
              </Select>
            )}
          </>
        }
        activeFilters={(days !== "30" ? 1 : 0) + (branchId ? 1 : 0)}
        onClearFilters={() => {
          setDays("30");
          setBranchId("");
        }}
        defaultSort={{ key: "at", dir: "desc" }}
        empty={
          <Empty
            icon={<Banknote className="h-8 w-8" />}
            title="No money out in these days"
            text="Costs and money to the bank will show here."
          />
        }
        short={(r) => ({
          right: amount(r),
          line: `${r.typeName} · ${r.branchName}`,
          note: when(r.at),
          below: (
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              {r.userName}
              {(r.photoUrl || r.canRemove) && rowButtons(r)}
            </div>
          ),
        })}
        columns={[
          {
            key: "what",
            label: "What",
            mobile: "title",
            canHide: false,
            sort: (r) => r.what,
            text: (r) => `${r.what} ${r.note} ${r.userName} ${r.branchName}`,
            render: (r) => (
              <div className={clsx(r.removedAt && "text-slate-500 line-through")}>
                <span className="font-medium">{r.what}</span>
                {r.note && <div className="text-xs text-slate-500">{r.note}</div>}
              </div>
            ),
          },
          {
            key: "kind",
            label: "Kind",
            mobile: "sub",
            sort: (r) => r.kind,
            render: (r) =>
              r.removedAt ? (
                <span title={`${r.removedBy}: ${r.removedReason}`}>
                  <Badge color="gray" className="max-w-full !whitespace-normal break-words">
                    Removed: {r.removedReason}
                  </Badge>
                </span>
              ) : (
                <Badge color={r.kind === "BANK" ? "blue" : "amber"}>{r.kind === "BANK" ? "To the bank" : "Cost"}</Badge>
              ),
          },
          {
            key: "amount",
            label: "Amount",
            sort: (r) => r.amount,
            render: amount,
          },
          { key: "type", label: "From", sort: (r) => r.typeName, render: (r) => r.typeName },
          { key: "branch", label: "Branch", sort: (r) => r.branchName, render: (r) => r.branchName },
          {
            key: "at",
            label: "When",
            sort: (r) => new Date(r.at).getTime(),
            render: (r) => (
              <span className="whitespace-nowrap" title={date(r.at, true)}>
                {when(r.at)}
              </span>
            ),
          },
          { key: "by", label: "By", sort: (r) => r.userName, render: (r) => r.userName },
          {
            key: "do",
            label: "",
            canHide: false,
            render: rowButtons,
          },
        ]}
      />
      {add && (
        <AddMoneyOut
          branches={br?.branches ?? []}
          noBranch={!!br && !br.branches.length}
          startBranch={branchId || user.branchId || ""}
          onClose={() => setAdd(false)}
          onSaved={() => {
            setAdd(false);
            mutate();
          }}
        />
      )}
      {remove && (
        <RemoveLine
          row={remove}
          onClose={() => setRemove(null)}
          onDone={() => {
            setRemove(null);
            mutate();
          }}
        />
      )}
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Photo" wide>
        {photo && <img src={photo} alt="" className="mx-auto max-h-[70vh] rounded" />}
      </Modal>
    </div>
  );
}

function AddMoneyOut({
  branches,
  noBranch,
  startBranch,
  onClose,
  onSaved,
}: {
  branches: ApiData<typeof BranchesGet>["branches"];
  noBranch: boolean;
  startBranch: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useApp();
  const { data: pt } = useSWR<ApiData<typeof PaymentTypesGet>>("/payment-types", fetcher);
  const [kind, setKind] = useState<"COST" | "BANK">("COST");
  const [branchId, setBranchId] = useState(startBranch);
  const [what, setWhat] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("");
  const [typeId, setTypeId] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One key for this form: two clicks on Save make one line, not two.
  const [formKey] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const toast = useToast();
  const branch = branches.find((b) => b.id === branchId);
  const currencies = branch?.city.country.currencies ?? [];
  const cur = currencies.includes(currency) ? currency : (currencies[0] ?? "");
  const types = (pt?.types ?? []).filter(
    (t) =>
      t.active && (!t.countryId || t.countryId === branch?.city.countryId) && (kind === "COST" || t.kind === "CASH"),
  );
  const type = types.find((t) => t.id === typeId) ?? types.find((t) => t.kind === "CASH") ?? types[0];
  const typed = typedNumber(amount);
  const ok = !!branch && !!type && (typed ?? 0) > 0 && (kind === "BANK" || what.trim().length >= 2);

  const photoGoes = usePhotoGoing();
  const save = async () => {
    if (photoGoing()) return toast.error(PHOTO_WAIT);
    setBusy(true);
    try {
      await api("/money-out", {
        body: {
          branchId,
          kind,
          what,
          amount: typed,
          currency: cur,
          paymentTypeId: type?.id ?? "",
          note,
          photoUrl: photo,
          formKey,
        },
      });
      toast.ok("Saved.");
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
      title="Add money out"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy || photoGoes} disabled={!ok} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {user.allBranches && noBranch && (
          <AddFirst text="There is no branch yet. Add a branch first." link="Open Branches" href="/places" />
        )}
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["COST", "A cost", "Rent, fuel, tea..."],
              ["BANK", "To the bank", "Cash you put in the bank"],
            ] as const
          ).map(([k, label, hint]) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={clsx(
                "rounded-lg border-2 p-3 text-left text-sm",
                kind === k ? "border-brand bg-brand-50 dark:bg-slate-800" : "border-slate-200 dark:border-slate-700",
              )}
            >
              <b>{label}</b>
              <div className="text-xs text-slate-500">{hint}</div>
            </button>
          ))}
        </div>
        {user.allBranches && (
          <Field label="Branch">
            <Select data-field="branchId" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">Pick a branch</option>
              {branches
                .filter((b) => b.active)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}, {b.city.name}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        <Field label={kind === "BANK" ? "Which bank? (you can leave it empty)" : "What was it for?"}>
          <Input
            data-field="what"
            value={what}
            maxLength={200}
            onChange={(e) => setWhat(e.target.value)}
            placeholder={kind === "BANK" ? "Like CBE, Bole branch" : "Like fuel for the car"}
          />
        </Field>
        <div className="grid grid-cols-[1fr_110px] gap-2">
          <Field label="Amount" error={Number.isNaN(typed) ? BAD_NUMBER : null}>
            <Input data-field="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Money type">
            <Select data-field="currency" value={cur} onChange={(e) => setCurrency(e.target.value)}>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
        </div>
        {!branch ? null : !pt ? (
          <Skeleton rows={1} />
        ) : (
          <Field label="Where does the money come from?">
            <Select data-field="paymentTypeId" value={type?.id ?? ""} onChange={(e) => setTypeId(e.target.value)}>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Note (you can leave it empty)">
          <Input data-field="note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <PhotoPick
          label="Photo of the paper (you can leave it empty)"
          value={photo}
          onChange={setPhoto}
          folder="proof"
        />
      </div>
    </Modal>
  );
}

function RemoveLine({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      await api(`/money-out/${row.id}/remove`, { body: { reason } });
      toast.ok("Removed. It is not counted any more.");
      onDone();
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
      title="Remove this line?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            No, keep it
          </Button>
          <Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={save}>
            Yes, remove
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm">
        {row.what}: <b>{formatMoney(row.amount, row.currency)}</b>. It stays in the list with a line through it, but it
        is not counted any more.
      </p>
      <Field label="Why is it wrong?">
        <Input data-field="reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}
