"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { Alert, Input } from "@/components/ui";
import { COLORS, colorWarnings, textOn, type WebsiteSettings } from "@/lib/website";

type Props = { site: WebsiteSettings; change: (patch: Partial<WebsiteSettings>) => void };

export function Colors({ site, change }: Props) {
  return (
    <div className="space-y-5">
      <ColorPick
        label="Main color"
        hint="The big parts of the page."
        value={site.mainColor}
        colors={COLORS.mainColor}
        onChange={(mainColor) => change({ mainColor })}
      />
      <ColorPick
        label="Accent color"
        hint="The most important buttons, and small things that must stand out."
        value={site.accentColor}
        colors={COLORS.accentColor}
        onChange={(accentColor) => change({ accentColor })}
      />
      {colorWarnings(site).map((w) => (
        <Alert key={w} kind="warn">
          {w}
        </Alert>
      ))}
    </div>
  );
}

/** "#FFEE00" or "ffee00" → "#ffee00". Something else → "". */
const readColor = (typed: string) => {
  const code = typed.trim().replace(/^#/, "").toLowerCase();
  return /^[0-9a-f]{6}$/.test(code) ? `#${code}` : "";
};

function ColorPick({
  label,
  hint,
  value,
  colors,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  colors: { name: string; color: string }[];
  onChange: (color: string) => void;
}) {
  // What the person types. null = nobody is typing, so the box shows the color.
  const [typed, setTyped] = useState<string | null>(null);
  const color = typed === null ? value : readColor(typed);
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {colors.map((c) => {
          const on = c.color === value.toLowerCase();
          return (
            <button
              key={c.color}
              type="button"
              onClick={() => {
                setTyped(null);
                onChange(c.color);
              }}
              aria-pressed={on}
              aria-label={c.name}
              title={c.name}
              className="grid h-10 w-10 place-items-center rounded-full border border-slate-300 aria-pressed:ring-2 aria-pressed:ring-brand aria-pressed:ring-offset-2 dark:border-slate-600 dark:ring-offset-slate-900"
              style={{ background: c.color, color: textOn(c.color) }}
            >
              {on && <Check className="h-5 w-5" />}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span>Or pick any color:</span>
        <input
          type="color"
          aria-label={`${label}: pick any color`}
          value={value}
          onChange={(e) => {
            setTyped(null);
            onChange(e.target.value);
          }}
          className="h-10 w-14 cursor-pointer rounded border border-slate-300 bg-transparent dark:border-slate-700"
        />
        <Input
          aria-label={`${label}: color code`}
          className="w-28"
          maxLength={7}
          value={typed ?? value}
          aria-invalid={!color}
          onChange={(e) => {
            setTyped(e.target.value);
            const c = readColor(e.target.value);
            if (c) onChange(c);
          }}
          // A wrong code stays, with the reason under it. Before, it went away and nobody knew why.
          onBlur={() => color && setTyped(null)}
        />
      </div>
      {!color && (
        <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
          Type a color like #ffee00, or pick one. Now the old color is still used.
        </p>
      )}
      <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
    </fieldset>
  );
}
