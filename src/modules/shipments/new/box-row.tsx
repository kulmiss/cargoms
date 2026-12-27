"use client";
// New shipment: one box, with its photo.
import { Trash2, AlertTriangle } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { Field, Input, Select } from "@/components/ui";
import type { Category, Tag, Box } from "@/modules/shipments/new/shared";
import { TagPick } from "@/modules/shipments/tag-pick";
import { PhotoPick } from "@/modules/shipments/new/photo-pick";

export function BoxRow({
  n,
  box,
  wrong,
  categories,
  tags,
  line,
  currency,
  photos,
  onChange,
  onRemove,
}: {
  n: number;
  box: Box;
  /** What the server said about this box. */
  wrong: string | null;
  categories: Category[];
  /** Item tags. Empty = all are turned off: then the worker writes what is inside. */
  tags: Tag[];
  line: { price: number | null; problem: string | null; cat: Category | undefined };
  currency: string;
  photos: boolean;
  /** Only what changed. A photo is ready later, and must not bring back the old text of the other boxes. */
  onChange: (b: Partial<Box>) => void;
  onRemove?: () => void;
}) {
  return (
    <div role="group" aria-label={`Box ${n}`} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-500">
        BOX {n}
        <span className="ml-auto text-sm font-semibold text-slate-900 dark:text-slate-100">
          {line.price != null ? formatMoney(line.price, currency) : ""}
        </span>
        {onRemove && (
          <button
            onClick={onRemove}
            className="-my-1 rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
            aria-label="Remove box"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <Select
        className="sm:max-w-64"
        data-field={`boxes.${n - 1}.categoryId`}
        aria-label={`Box ${n}: category`}
        value={box.categoryId}
        onChange={(e) => onChange({ categoryId: e.target.value })}
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.mode === "KG" ? " (per kg)" : ""}
          </option>
        ))}
      </Select>
      {tags.length > 0 && (
        <div className="mt-3">
          <div className="label">What is inside? Press all that fit.</div>
          <TagPick
            tags={tags}
            value={box.tagIds}
            onChange={(tagIds) => onChange({ tagIds })}
            name={`Box ${n}: what is inside`}
            field={`boxes.${n - 1}.tagIds`}
          />
        </div>
      )}
      <Input
        className="mt-3"
        data-field={`boxes.${n - 1}.description`}
        aria-label={tags.length > 0 ? `Box ${n}: more details` : `Box ${n}: what is inside`}
        value={box.description}
        onChange={(e) => onChange({ description: e.target.value })}
        placeholder={tags.length > 0 ? "More details (only if needed)" : "What is inside? e.g. clothes, shoes"}
      />
      <div className="mt-2 grid grid-cols-2 items-end gap-2 max-[400px]:grid-cols-1 sm:grid-cols-[1fr_1fr_auto] lg:max-xl:grid-cols-2">
        <Field label="Weight in kg">
          <Input
            inputMode="decimal"
            data-field={`boxes.${n - 1}.weightKg`}
            value={box.weightKg}
            onChange={(e) => onChange({ weightKg: e.target.value })}
            placeholder={line.cat?.mode === "KG" ? "Needed" : "Only if it is big"}
          />
        </Field>
        <Field label="Value (what it is worth)">
          <Input
            inputMode="decimal"
            data-field={`boxes.${n - 1}.declaredValue`}
            value={box.declaredValue}
            onChange={(e) => onChange({ declaredValue: e.target.value })}
          />
        </Field>
        {photos && <PhotoPick small value={box.photoUrl} onChange={(v) => onChange({ photoUrl: v })} folder="items" />}
      </div>
      {wrong && <p className="mt-2 text-xs text-red-600">{wrong}</p>}
      {!wrong && line.problem && (
        <div className="mt-2 flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          {line.problem}
        </div>
      )}
    </div>
  );
}
