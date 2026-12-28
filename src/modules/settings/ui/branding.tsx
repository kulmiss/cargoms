"use client";
// Settings, tab Branding: the name, the logo and the colors.
import { useState, type CSSProperties } from "react";
import { Button, Field, Input } from "@/components/ui";
import { FALLBACK_COMPANY_NAME } from "@/lib/company";
import { usePhotoGoing } from "@/lib/use-photo-going";
import { ImagePick } from "@/modules/settings/ui/image-pick";
import { type Settings, useSave } from "@/modules/settings/ui/shared";

export function Branding({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
  const [b, setB] = useState(s.branding);
  const goodColor = /^#[0-9a-f]{6}$/i.test(b.brandColor);
  const photoGoes = usePhotoGoing();
  const { busy, save } = useSave(onSaved);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,42rem)_minmax(0,24rem)]">
      <div className="card max-w-2xl space-y-4 p-5">
        <Field label="Company name">
          <Input
            data-field="name"
            value={b.name}
            onChange={(e) => setB({ ...b, name: e.target.value })}
            maxLength={40}
            placeholder={FALLBACK_COMPANY_NAME}
            required
          />
        </Field>
        <Field label="Slogan">
          <Input
            data-field="slogan"
            value={b.slogan}
            onChange={(e) => setB({ ...b, slogan: e.target.value })}
            maxLength={80}
          />
        </Field>
        <Field
          label="Brand color"
          error={goodColor ? null : "Type a color like #2563eb, or pick one."}
          hint="Used for buttons and the menu."
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              aria-label="Pick a brand color"
              value={goodColor ? b.brandColor : "#000000"}
              onChange={(e) => setB({ ...b, brandColor: e.target.value })}
              className="h-10 w-14 cursor-pointer rounded border border-slate-300 bg-transparent"
            />
            <Input
              data-field="brandColor"
              value={b.brandColor}
              onChange={(e) => setB({ ...b, brandColor: e.target.value })}
              className="w-32"
            />
            {["#2563eb", "#0f766e", "#7c3aed", "#dc2626", "#ea580c"].map((c) => (
              <button
                key={c}
                data-change
                onClick={() => setB({ ...b, brandColor: c })}
                className="h-7 w-7 rounded-full border-2 border-white shadow"
                style={{ background: c }}
                aria-label={c}
              />
            ))}
          </div>
        </Field>
        <ImagePick
          label="Logo"
          value={b.logoUrl}
          onChange={(v) => setB({ ...b, logoUrl: v })}
          hint="A square picture works best."
        />
        <ImagePick
          label="Login page picture"
          value={b.loginImageUrl}
          onChange={(v) => setB({ ...b, loginImageUrl: v })}
          hint="A big picture shown next to the login form on computers."
        />
        <div className="flex justify-end">
          <Button loading={busy || photoGoes} disabled={!goodColor} onClick={() => save({ branding: b }, true)}>
            Save branding
          </Button>
        </div>
      </div>
      <BrandPreview b={{ ...b, brandColor: goodColor ? b.brandColor : s.branding.brandColor }} />
    </div>
  );
}

/** A small picture of the system with the new name, logo and color. Nothing here can be pressed. */
function BrandPreview({ b }: { b: Settings["settings"]["branding"] }) {
  const name = b.name.trim() || FALLBACK_COMPANY_NAME;
  return (
    <section className="card max-w-2xl p-5" aria-label="Preview" data-testid="brand-preview">
      <h2 className="font-semibold">Preview</h2>
      <p className="mb-3 text-xs text-slate-500">This is how it will look. Press Save branding to use it.</p>
      <div
        className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"
        style={{ "--brand": b.brandColor } as CSSProperties}
      >
        <div className="flex items-center gap-2.5 bg-[var(--topbar)] p-3 text-white">
          {b.logoUrl ? (
            <img src={b.logoUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-contain" />
          ) : (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--brand)] font-bold">
              {name.slice(0, 1)}
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="block truncate text-xs text-slate-300">{b.slogan}</span>
          </span>
        </div>
        <div className="space-y-3 bg-slate-100 p-3 dark:bg-slate-950">
          <div className="flex h-10 items-center justify-center rounded-lg bg-[var(--brand)] text-sm font-semibold text-white">
            New shipment
          </div>
          <div className="rounded-lg bg-white p-3 text-sm dark:bg-slate-900">
            <span className="border-b-2 border-[var(--brand)] pb-1 font-medium">Shipments</span>
            <div className="mt-3 text-xs text-slate-500">A list or a form is here.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
