"use client";
// The item tags of one box: press all that are inside. Used by New shipment and by the window to change an item.
import { useState } from "react";
import clsx from "clsx";
import { Check } from "lucide-react";
import { MAX_TAGS } from "@/lib/item-tag";

/** With more tags than this, only the first ones show, until the worker asks for all. */
const SHOWN = 12;

export function TagPick({
  tags,
  value,
  onChange,
  name,
  field,
}: {
  tags: { id: string; name: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** What a screen reader says, like "Box 1: what is inside". */
  name: string;
  /** The name in the form, so the box can turn red (see markField). */
  field: string;
}) {
  const [all, setAll] = useState(false);
  const full = value.length >= MAX_TAGS;
  const shown = all || tags.length <= SHOWN ? tags : tags.filter((t, i) => i < SHOWN || value.includes(t.id));
  // Always in the order of the list, so the receipt reads the same each time.
  const press = (id: string) =>
    onChange(tags.map((t) => t.id).filter((x) => (x === id ? !value.includes(x) : value.includes(x))));
  return (
    <div
      role="group"
      aria-label={name}
      data-field={field}
      tabIndex={-1}
      className="flex flex-wrap gap-1.5 rounded-lg outline-none aria-invalid:ring-2 aria-invalid:ring-red-500 aria-invalid:ring-offset-4 dark:aria-invalid:ring-offset-slate-900"
    >
      {shown.map((t) => {
        const on = value.includes(t.id);
        return (
          <label
            key={t.id}
            className={clsx(
              "relative flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-sm transition [overflow-wrap:anywhere] has-focus-visible:ring-2 has-focus-visible:ring-brand/40",
              on
                ? "border-brand bg-brand text-white"
                : "border-slate-300 bg-white hover:border-brand dark:border-slate-700 dark:bg-slate-800/70",
              !on && full ? "cursor-not-allowed opacity-50" : "cursor-pointer",
            )}
          >
            <input
              type="checkbox"
              checked={on}
              disabled={!on && full}
              onChange={() => press(t.id)}
              className="absolute inset-0 cursor-[inherit] appearance-none opacity-0"
            />
            {on && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            {t.name}
          </label>
        );
      })}
      {shown.length < tags.length && (
        <button
          type="button"
          className="min-h-9 rounded-full px-3 text-sm font-medium text-brand hover:underline"
          onClick={() => setAll(true)}
        >
          Show all ({tags.length})
        </button>
      )}
    </div>
  );
}
