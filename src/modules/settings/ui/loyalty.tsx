"use client";
// Settings, tab Loyalty: the levels and the discounts.
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Alert, Button, Field, Input, Select, Toggle } from "@/components/ui";
import {
  LOYALTY_COLORS,
  LOYALTY_COLOR_KEYS,
  LOYALTY_LIMITS as LL,
  loyaltyProblem,
  ordinal,
  sortLevels,
  type LoyaltyColor,
  type LoyaltySettings,
} from "@/lib/loyalty";
import { LoyaltyBadge } from "@/components/loyalty-badge";
import { type Settings, useSave } from "@/modules/settings/ui/shared";

// Loyalty rewards: every Xth shipment of a customer gets a discount. The level (by the number of shipments) decides the %.
type LevelRow = { key: number; name: string; from: string; percent: string; color: LoyaltyColor };

export function Loyalty({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
  const l: LoyaltySettings = s.loyalty;
  const [on, setOn] = useState(l.on);
  const [every, setEvery] = useState(String(l.every));
  const [rows, setRows] = useState<LevelRow[]>(() =>
    sortLevels(l.levels).map((x, i) => ({
      key: i,
      name: x.name,
      from: String(x.from),
      percent: String(x.percent),
      color: x.color,
    })),
  );
  const [next, setNext] = useState(l.levels.length + 1);
  const { busy, save } = useSave(onSaved);
  const value: LoyaltySettings = {
    on,
    every: Number(every),
    levels: rows.map((r) => ({
      name: r.name.trim(),
      from: Number(r.from),
      percent: Number(r.percent),
      color: r.color,
    })),
  };
  const problem =
    every === "" || rows.some((r) => r.from === "" || r.percent === "")
      ? "Please fill in every number."
      : loyaltyProblem(value);
  const set = (key: number, patch: Partial<LevelRow>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const sorted = sortLevels(value.levels);
  const n = Number(every) || 10;
  return (
    <div className="card max-w-3xl space-y-4 p-5">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <div>
          <div className="font-medium">Loyalty rewards</div>
          <div className="text-sm text-slate-500">
            Customers who send many shipments get a discount. Only the sender counts. When this is off, shipments are
            not counted and no discount is given.
          </div>
        </div>
        <Toggle checked={on} onChange={setOn} label="Loyalty rewards" />
      </div>
      <Field
        label="Every how many shipments?"
        hint={`${LL.minEvery} to ${LL.maxEvery}. Example: ${n} = the ${ordinal(n)}, ${ordinal(n * 2)}, ${ordinal(n * 3)}... shipment of a customer gets the discount.`}
      >
        <Input
          data-field="every"
          type="number"
          min={LL.minEvery}
          max={LL.maxEvery}
          className="w-32"
          value={every}
          onChange={(e) => setEvery(e.target.value)}
        />
      </Field>
      <div>
        <div className="font-medium">Levels</div>
        <p className="text-sm text-slate-500">
          A customer moves up a level when they have sent more shipments. Each level has its own discount (1% to{" "}
          {LL.maxPercent}%) and badge color. Up to {LL.maxLevels} levels.
        </p>
        <div className="mt-3 space-y-2">
          {rows.map((r, i) => (
            <div
              key={r.key}
              className="grid grid-cols-2 items-end gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-[1fr_120px_100px_140px_auto] dark:border-slate-700"
            >
              <Field label="Level name">
                <Input
                  data-field="name"
                  value={r.name}
                  maxLength={20}
                  onChange={(e) => set(r.key, { name: e.target.value })}
                  aria-label={`Level ${i + 1}: name`}
                />
              </Field>
              <Field label="From shipment">
                <Input
                  data-field="from"
                  type="number"
                  min={1}
                  value={r.from}
                  onChange={(e) => set(r.key, { from: e.target.value })}
                  aria-label={`Level ${i + 1}: from shipment`}
                />
              </Field>
              <Field label="Discount %">
                <Input
                  data-field="percent"
                  type="number"
                  min={1}
                  max={LL.maxPercent}
                  value={r.percent}
                  onChange={(e) => set(r.key, { percent: e.target.value })}
                  aria-label={`Level ${i + 1}: discount %`}
                />
              </Field>
              <Field label="Badge color">
                <Select
                  data-field="color"
                  value={r.color}
                  onChange={(e) => set(r.key, { color: e.target.value as LoyaltyColor })}
                  aria-label={`Level ${i + 1}: badge color`}
                >
                  {LOYALTY_COLOR_KEYS.map((c) => (
                    <option key={c} value={c}>
                      {LOYALTY_COLORS[c].label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-center gap-2 pb-1.5">
                <LoyaltyBadge count={Number(r.from) || 1} color={r.color} level={r.name} />
                <Button
                  data-change
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove level ${r.name || i + 1}`}
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}
                />
              </div>
            </div>
          ))}
          {rows.length === 0 && <p className="text-sm text-slate-500">No levels yet.</p>}
        </div>
        {rows.length < LL.maxLevels && (
          <Button
            data-change
            variant="secondary"
            size="sm"
            className="mt-2"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => {
              const last = sorted[sorted.length - 1];
              setRows((all) => [
                ...all,
                {
                  key: next + 1000,
                  name: "",
                  from: String(last ? last.from + 50 : 1),
                  percent: String(Math.min(LL.maxPercent, last ? last.percent + 5 : 10)),
                  color: "blue",
                },
              ]);
              setNext(next + 1);
            }}
          >
            Add level
          </Button>
        )}
      </div>
      {!problem && sorted.length > 0 && (
        <Alert>
          <div className="font-medium">How it works now:</div>
          {sorted.map((x, i) => {
            const to = sorted[i + 1] ? `${sorted[i + 1].from - 1}` : null;
            return (
              <div key={x.name}>
                {x.name}: shipments {x.from}
                {to ? ` to ${to}` : " and more"}. Every {ordinal(n)} shipment gets {x.percent}% off.
              </div>
            );
          })}
          {sorted[0].from > 1 && <div>Shipments 1 to {sorted[0].from - 1}: no discount.</div>}
          <div className="mt-1 text-xs">
            If a worker removes a discount, the next shipment gets it. Cancelled shipments do not count.
          </div>
        </Alert>
      )}
      {problem && <Alert kind="warn">{problem}</Alert>}
      <div className="flex justify-end">
        <Button loading={busy} disabled={!!problem} onClick={() => save({ loyalty: value })}>
          Save loyalty
        </Button>
      </div>
    </div>
  );
}
