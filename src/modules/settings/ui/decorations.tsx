"use client";
// Settings, tab Decorations.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Field, Input, Toggle } from "@/components/ui";
import { useApp } from "@/components/app-context";
import { BarDecoration } from "@/components/decoration";
import { DECORATIONS, decorationNow, decorationToday } from "@/lib/decorations";
import { type Settings, useSave } from "@/modules/settings/ui/shared";

// Holiday decorations: one event at a time. Only the super admin sees this part.
export function Decorations({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
  const router = useRouter();
  const { dayText } = useApp();
  const [f, setF] = useState(s.decoration);
  const { busy, save } = useSave(() => {
    onSaved();
    router.refresh(); // show it (or take it away) in the top bar at once
  });
  const showing = decorationNow(s.decoration);
  const over = s.decoration.on && !showing;
  return (
    <div className="card max-w-2xl space-y-5 p-5">
      <Alert kind={showing ? "ok" : "info"}>
        {showing
          ? `Now ON: ${showing.name}. ${
              s.decoration.until
                ? `The last day is ${dayText(s.decoration.until)}. Then it turns off by itself.`
                : "It stays on until you turn it off."
            }`
          : over
            ? `Now OFF. The last day was ${dayText(s.decoration.until)}.`
            : "Now OFF. The system has its normal look."}
      </Alert>
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-medium">Show the decoration</div>
          <p className="text-sm text-slate-500">All staff and customers see it. Receipts and stickers do not change.</p>
        </div>
        <Toggle label="Show the decoration" checked={f.on} onChange={(on) => setF({ ...f, on })} />
      </div>
      <fieldset>
        <legend className="label">Event</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {DECORATIONS.map((d) => (
            <label
              key={d.key}
              className="cursor-pointer overflow-hidden rounded-lg border border-slate-200 has-checked:border-brand has-checked:ring-2 has-checked:ring-brand/20 has-focus-visible:ring-2 has-focus-visible:ring-brand dark:border-slate-700"
            >
              <span className="flex h-14 justify-center overflow-hidden bg-[#111827]">
                <BarDecoration event={d.key} className="shrink-0" />
              </span>
              <span className="flex items-center gap-2 px-3 py-2 text-sm">
                <input
                  type="radio"
                  name="event"
                  checked={f.event === d.key}
                  onChange={() => setF({ ...f, event: d.key })}
                />
                <span>
                  <span className="block font-medium">{d.name}</span>
                  <span className="block text-xs text-slate-500">{d.greeting}</span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label="Last day (you can leave it empty)"
        hint="After this day it turns off by itself. Empty = it stays on until you turn it off."
      >
        <Input
          data-field="until"
          type="date"
          min={decorationToday()}
          value={f.until}
          onChange={(e) => setF({ ...f, until: e.target.value })}
          className="sm:w-52"
        />
      </Field>
      <div className="flex justify-end">
        <Button loading={busy} onClick={() => save({ decoration: f })}>
          Save decorations
        </Button>
      </div>
    </div>
  );
}
