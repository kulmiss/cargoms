"use client";
import { DateBox } from "@/components/date-box";
import { AddFirst } from "@/components/add-first";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Lock, CheckCircle2, Image as ImageIcon, History } from "lucide-react";
import { api, fetcher, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { BAD_NUMBER, typedNumber, formatMoney, round2 } from "@/lib/money";
import {
  Alert,
  Badge,
  Button,
  Confirm,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  clsx,
  useToast,
} from "@/components/ui";
import { useLeaveGuard } from "@/components/leave-guard";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import type { POST as MoneyCheckConfirmPost } from "@/app/api/v1/money-check/confirm/route";
import type { GET as MoneyCheckGet } from "@/app/api/v1/money-check/route";
import type { GET as MoneyCheckHistoryGet } from "@/app/api/v1/money-check/history/route";
import { many } from "@/lib/plural";

type Line = ApiData<typeof MoneyCheckGet>["lines"][number];

export default function MoneyCheckPage() {
  const { user, can } = useApp();
  const guard = useLeaveGuard("The money check is not saved.");
  const sp = useSearchParams();
  const [branchId, setBranchId] = useState(sp.get("branchId") ?? user.branchId ?? "");
  const [day, setDay] = useState(sp.get("day") ?? "");
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>(user.allBranches ? "/branches" : null, fetcher);
  useEffect(() => {
    if (!branchId && br?.branches?.length) setBranchId(br.branches[0].id);
  }, [br, branchId]);
  const key =
    branchId || !user.allBranches
      ? `/money-check?${new URLSearchParams({ ...(branchId ? { branchId } : {}), ...(day ? { day } : {}) })}`
      : null;
  const { data, mutate } = useSWR<ApiData<typeof MoneyCheckGet>>(key, fetcher);
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  // The amounts this person typed and did not save yet. Another manager can count the same day at the same time:
  // only these are saved, and new numbers of the other manager show in all other boxes.
  const typed = useRef(new Set<string>());
  const latest = useRef({ counted, note });
  useEffect(() => {
    latest.current = { counted, note };
  });
  const type = (k: string, v: string) => {
    typed.current.add(k);
    setCounted({ ...counted, [k]: v });
  };
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [proofs, setProofs] = useState<{ list: Line["proofs"]; currency: string } | null>(null);
  const [hist, setHist] = useState(false);
  const toast = useToast();
  const locked = data?.status === "CONFIRMED";
  const canDo = can("moneycheck.do") && !locked;

  useEffect(() => {
    if (!data) return;
    const c: Record<string, string> = {};
    for (const l of data.lines)
      c[`${l.userId}|${l.paymentTypeId}|${l.currency}`] = l.counted == null ? "" : String(l.counted);
    // A new payment can come in while someone counts. Then keep the numbers they typed. Not when the day is locked now.
    const keep = guard.typed() && data.status !== "CONFIRMED";
    if (!keep) typed.current.clear();
    setCounted((old) => {
      for (const k of typed.current) if (k in c && k in old) c[k] = old[k];
      return c;
    });
    if (!keep) setNote(data.check?.note ?? "");
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const workers = useMemo(() => {
    const m = new Map<string, { userId: string; userName: string; lines: Line[] }>();
    for (const l of data?.lines ?? []) {
      const w = m.get(l.userId) ?? { userId: l.userId, userName: l.userName, lines: [] as Line[] };
      w.lines.push(l);
      m.set(l.userId, w);
    }
    return [...m.values()];
  }, [data]);

  const num = (k: string) => typedNumber(counted[k]);
  const liveTotals = useMemo(() => {
    const t = new Map<
      string,
      { typeName: string; currency: string; expected: number; counted: number; missing: boolean }
    >();
    for (const l of data?.lines ?? []) {
      const k = `${l.paymentTypeId}|${l.currency}`;
      const x = t.get(k) ?? { typeName: l.typeName, currency: l.currency, expected: 0, counted: 0, missing: false };
      x.expected = round2(x.expected + l.expected);
      const c = num(`${l.userId}|${l.paymentTypeId}|${l.currency}`);
      if (c == null || Number.isNaN(c)) x.missing = true;
      x.counted = round2(x.counted + (c || 0));
      t.set(k, x);
    }
    return [...t.values()];
  }, [data, counted]); // eslint-disable-line react-hooks/exhaustive-deps

  const newNote = note === (data?.check?.note ?? "") ? {} : { note };
  const save = async (silent = false) => {
    if (!data) return false; // the buttons show only when the day is loaded
    if (data.lines.some((l) => Number.isNaN(num(`${l.userId}|${l.paymentTypeId}|${l.currency}`)))) {
      toast.error(BAD_NUMBER);
      return false;
    }
    const mine = [...typed.current];
    const sent = { counted, note };
    setBusy(true);
    try {
      await api("/money-check", {
        method: "PUT",
        body: {
          branchId: data.branch.id,
          day: data.day,
          ...newNote,
          lines: data.lines
            .map((l) => ({
              userId: l.userId,
              paymentTypeId: l.paymentTypeId,
              currency: l.currency,
              counted: num(`${l.userId}|${l.paymentTypeId}|${l.currency}`),
            }))
            .filter((l) => mine.includes(`${l.userId}|${l.paymentTypeId}|${l.currency}`)),
        },
      });
      // With slow internet people go on typing while it is being saved. That is not saved yet: it stays.
      // Before, those amounts went away without a word.
      for (const k of mine) if (latest.current.counted[k] === sent.counted[k]) typed.current.delete(k);
      if (!typed.current.size && latest.current.note === sent.note) guard.saved();
      if (!silent) {
        toast.ok("Saved. Not confirmed yet.");
        void mutate();
      }
      return true;
    } catch (e) {
      toast.error(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const doConfirm = async () => {
    const typedNow = typed.current.size > 0 || "note" in newNote;
    if (!data || (typedNow && !(await save(true)))) return;
    setBusy(true);
    try {
      const r = await api<ApiData<typeof MoneyCheckConfirmPost>>("/money-check/confirm", {
        body: {
          branchId: data.branch.id,
          day: data.day,
          ...newNote,
          seen: data.lines.map(({ userId, paymentTypeId, currency, expected }) => ({
            userId,
            paymentTypeId,
            currency,
            expected,
            counted: num(`${userId}|${paymentTypeId}|${currency}`),
          })),
        },
      });
      toast.ok(r.hasDiff ? "Confirmed. The difference was reported." : "Confirmed. The day is locked.");
      setConfirm(false);
      mutate();
    } catch (e) {
      toast.error(errorText(e));
      setConfirm(false);
      mutate(); // a new payment came in, or another manager confirmed: show the day how it is now
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {guard.dialog}
      <PageHeader
        title="Daily money check"
        sub="First check each worker's money. Then confirm the branch total. A confirmed day is locked."
        actions={
          <Button variant="secondary" icon={<History className="h-4 w-4" />} onClick={() => setHist(true)}>
            Past checks
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {user.allBranches && (
          <Select
            aria-label="Branch"
            className="w-64 max-w-full"
            value={branchId}
            onChange={(e) => {
              const id = e.target.value;
              guard.check(() => {
                typed.current.clear();
                setBranchId(id);
              });
            }}
          >
            {br?.branches?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}, {b.city.name}
              </option>
            ))}
          </Select>
        )}
        <DateBox
          aria-label="Day"
          className="w-48"
          value={day || data?.day || ""}
          max={data?.today}
          onChange={(e) => {
            const d = e.target.value;
            guard.check(() => {
              typed.current.clear();
              setDay(d);
            });
          }}
        />
        {data && (
          <div className="flex items-center">
            {locked ? (
              <Badge color="green">
                <Lock className="h-3 w-3" /> Confirmed by {data.check?.confirmedBy}
              </Badge>
            ) : (
              <Badge color="amber">Not confirmed</Badge>
            )}
          </div>
        )}
      </div>
      {user.allBranches && br && !br.branches.length ? (
        <AddFirst text="There is no branch yet, so there is no money to check." link="Add a branch" href="/places" />
      ) : !data ? (
        <Skeleton rows={6} />
      ) : data.lines.length === 0 ? (
        <div className="card">
          <Empty title="No money taken on this day" text="There is nothing to check." />
        </div>
      ) : (
        <div {...guard.watch} className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            {workers.map((w, i) => {
              const wTotal = w.lines.every((l) => {
                const c = num(`${l.userId}|${l.paymentTypeId}|${l.currency}`);
                return c != null && !Number.isNaN(c);
              });
              return (
                <div key={w.userId} className="card">
                  <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-600 dark:bg-slate-700 dark:text-white">
                      {i + 1}
                    </span>
                    <span className="font-semibold">{w.userName}</span>
                    {wTotal && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {w.lines.map((l) => {
                      const k = `${l.userId}|${l.paymentTypeId}|${l.currency}`;
                      const c = num(k);
                      const diff = c == null || Number.isNaN(c) ? null : round2(c - l.expected);
                      return (
                        <div key={k} className="grid items-center gap-2 px-4 py-3 sm:grid-cols-[1fr_150px_160px_110px]">
                          <div>
                            <div className="font-medium">
                              {l.typeName} <span className="text-xs text-slate-500">({many(l.count, "payment")})</span>
                            </div>
                            {l.proofs.length > 0 && (
                              <button
                                onClick={() => setProofs({ list: l.proofs, currency: l.currency })}
                                className="tap -mb-1 inline-flex items-center gap-1 py-1.5 text-xs text-brand hover:underline"
                              >
                                <ImageIcon className="h-3 w-3" /> {many(l.proofs.length, "payment photo")}
                              </button>
                            )}
                          </div>
                          <div className="text-sm">
                            <span className="text-xs text-slate-500">Should be </span>
                            <b>{formatMoney(l.expected, l.currency)}</b>
                            {l.expected < 0 && !locked && (
                              <div className="text-xs text-slate-500" data-testid="minus-hint">
                                Money given back. Type it with a minus: {l.expected}
                              </div>
                            )}
                          </div>
                          <div>
                            <Input
                              // Money given back is typed with a minus. The number keys of a phone have no minus.
                              inputMode={l.expected < 0 ? "text" : "decimal"}
                              disabled={!canDo}
                              aria-label={`${w.userName}, ${l.typeName}, ${l.currency}`}
                              value={counted[k] ?? ""}
                              onChange={(e) => type(k, e.target.value)}
                              placeholder={l.kind === "CASH" ? "Counted cash" : "Checked amount"}
                            />
                            {/* Bank money only: cash must be counted and typed. It never changes an amount that is typed. */}
                            {l.kind === "BANK" && canDo && !counted[k]?.trim() && (
                              <Button
                                variant="secondary"
                                size="sm"
                                className="mt-1.5 w-full"
                                data-change
                                aria-label={`Same as should be, ${l.typeName}, ${w.userName}`}
                                onClick={(e) => {
                                  type(k, String(l.expected));
                                  // The button goes away. With the keyboard (detail 0), go on from the box. Not after a
                                  // tap: a phone would open its number keys.
                                  if (e.detail === 0) e.currentTarget.parentElement?.querySelector("input")?.focus();
                                }}
                              >
                                Same as should be
                              </Button>
                            )}
                          </div>
                          <div
                            className={clsx(
                              "text-right text-sm font-semibold",
                              diff == null ? "text-slate-400" : diff === 0 ? "text-emerald-600" : "text-red-600",
                            )}
                          >
                            {diff == null
                              ? "—"
                              : diff === 0
                                ? "OK"
                                : `${diff > 0 ? "+" : ""}${formatMoney(diff, l.currency)}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <aside className="xl:sticky xl:top-[calc(var(--head,3.5rem)+1.5rem)] xl:self-start">
            <div className="card p-4">
              <h2 className="font-semibold">Branch total</h2>
              <div className="mt-3 space-y-2">
                {liveTotals.map((t) => {
                  const diff = round2(t.counted - t.expected);
                  return (
                    <div
                      key={t.typeName + t.currency}
                      className="rounded-lg bg-slate-50 p-2.5 text-sm dark:bg-slate-800/60"
                    >
                      <div className="flex justify-between font-medium">
                        <span>{t.typeName}</span>
                        <span>{t.currency}</span>
                      </div>
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>Should be</span>
                        <span>{formatMoney(t.expected, t.currency)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>Counted</span>
                        <span>{t.missing ? "not finished" : formatMoney(t.counted, t.currency)}</span>
                      </div>
                      {!t.missing && (
                        <div
                          className={clsx(
                            "flex justify-between text-xs font-semibold",
                            diff === 0 ? "text-emerald-600" : "text-red-600",
                          )}
                        >
                          <span>Difference</span>
                          <span>{diff === 0 ? "None" : formatMoney(diff, t.currency)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {data.loyalty?.length > 0 && (
                <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
                  <div className="font-medium">Loyalty discounts this day</div>
                  {data.loyalty.map((x) => (
                    <div key={x.currency} className="flex justify-between text-xs">
                      <span>
                        {x.count} shipment{x.count === 1 ? "" : "s"}
                      </span>
                      <span>− {formatMoney(x.amount, x.currency)}</span>
                    </div>
                  ))}
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Only for your information. These customers pay less, so this money is not in the totals.
                  </div>
                </div>
              )}
              {data.cashOut.length > 0 && (
                <div
                  className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-sm dark:border-amber-900 dark:bg-amber-950/40"
                  data-testid="cash-out"
                >
                  <div className="font-medium">Cash that went out this day</div>
                  {data.cashOut.map((x) => (
                    <div key={x.currency} className="flex justify-between text-xs">
                      <span>Costs and bank</span>
                      <span>{formatMoney(round2(x.cost + x.bank), x.currency)}</span>
                    </div>
                  ))}
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    This cash is not in the cash box any more. If it came from this day&apos;s money, add it to the cash
                    you counted.
                  </div>
                </div>
              )}
              <Field label="Note" className="mt-3">
                <Textarea
                  rows={2}
                  value={note}
                  disabled={!canDo}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Explain any difference"
                />
              </Field>
              {data.late.length > 0 && (
                <Alert kind="warn" className="mt-3">
                  {many(data.late.length, "payment")} came after this day was confirmed.{" "}
                  {data.late.length === 1 ? "It is" : "They are"} not in this check.
                </Alert>
              )}
              {canDo && (
                <div className="mt-4 grid gap-2">
                  <Button variant="secondary" loading={busy && !confirm} onClick={() => save()}>
                    Save (not confirmed)
                  </Button>
                  <Button onClick={() => setConfirm(true)} disabled={busy || liveTotals.some((t) => t.missing)}>
                    Confirm branch total
                  </Button>
                  {liveTotals.some((t) => t.missing) && (
                    <p className="text-center text-xs text-slate-500">Check every worker first.</p>
                  )}
                </div>
              )}
              {locked && (
                <Alert kind="ok" className="mt-3">
                  This day is locked. Nobody can change it.
                </Alert>
              )}
            </div>
          </aside>
        </div>
      )}
      <Confirm
        open={confirm}
        title="Confirm and lock this day?"
        text="After this, nobody can change the money for this day. If there is a difference, it will be reported."
        yes="Yes, confirm"
        loading={busy}
        onNo={() => setConfirm(false)}
        onYes={doConfirm}
      />
      <Modal open={!!proofs} onClose={() => setProofs(null)} title="Payment photos" wide>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {proofs?.list.map((p) => (
            <a
              key={p.url}
              href={p.url}
              target="_blank"
              rel="noreferrer"
              className="block rounded-lg border border-slate-200 p-1 dark:border-slate-700"
            >
              <img src={p.url} alt="" loading="lazy" decoding="async" className="h-40 w-full rounded object-cover" />
              <div className="mt-1 flex justify-between px-1 text-xs">
                <span className="font-mono">{p.code}</span>
                <span>{formatMoney(p.amount, proofs.currency)}</span>
              </div>
            </a>
          ))}
        </div>
      </Modal>
      {hist && (
        <PastChecks
          branchId={user.allBranches ? "" : branchId}
          onClose={() => setHist(false)}
          onPick={(b, d) => {
            setHist(false);
            guard.check(() => {
              setBranchId(b);
              setDay(d);
            });
          }}
        />
      )}
    </div>
  );
}

/** Many days can be open. The first ones are enough, so the checks below stay easy to find. */
const SHORT_LIST = 10;

function PastChecks({
  branchId,
  onClose,
  onPick,
}: {
  branchId: string;
  onClose: () => void;
  onPick: (b: string, d: string) => void;
}) {
  const { dayText } = useApp();
  const { data } = useSWR<ApiData<typeof MoneyCheckHistoryGet>>(
    `/money-check/history${branchId ? `?branchId=${branchId}` : ""}`,
    fetcher,
  );
  const row = "flex w-full items-center gap-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50";
  const [all, setAll] = useState(false);
  // A day that was started but not confirmed is in the first list already.
  const past =
    data?.checks.filter((c) => !data.open.some((o) => o.branchId === c.branchId && o.day === c.dayKey)) ?? [];
  return (
    <Modal open onClose={onClose} title="Past money checks" wide>
      {!data ? (
        <Skeleton />
      ) : past.length + data.open.length === 0 ? (
        <p className="text-sm text-slate-500">No checks yet.</p>
      ) : (
        <div className="space-y-4">
          {data.open.length > 0 && (
            <section aria-label="Not confirmed">
              <h3 className="font-semibold">Not confirmed ({data.open.length})</h3>
              <p className="text-sm text-slate-500">
                These days have money, but nobody confirmed it. The last 60 days.
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(all ? data.open : data.open.slice(0, SHORT_LIST)).map((o) => (
                  <button key={o.branchId + o.day} onClick={() => onPick(o.branchId, o.day)} className={row}>
                    <span className="w-28 font-medium">{dayText(o.day)}</span>
                    <span className="flex-1">{o.branchName}</span>
                    <span className="text-slate-500">{many(o.payments, "payment")}</span>
                    <Badge color="amber">Not confirmed</Badge>
                  </button>
                ))}
              </div>
              {!all && data.open.length > SHORT_LIST && (
                <Button variant="secondary" size="sm" className="mt-2" onClick={() => setAll(true)}>
                  Show all {data.open.length}
                </Button>
              )}
            </section>
          )}
          {past.length > 0 && (
            <section aria-label="Checks">
              {data.open.length > 0 && <h3 className="font-semibold">Checks</h3>}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {past.map((c) => (
                  <button key={c.id} onClick={() => onPick(c.branchId, c.dayKey)} className={row}>
                    <span className="w-28 font-medium">{dayText(c.dayKey)}</span>
                    <span className="flex-1">{c.branchName}</span>
                    {c.status === "CONFIRMED" ? (
                      <Badge color="green">Confirmed</Badge>
                    ) : (
                      <Badge color="amber">Open</Badge>
                    )}
                    {c.hasDiff && <Badge color="red">Difference</Badge>}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}
