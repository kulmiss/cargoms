"use client";
// The boxes of one part of the landing page: its texts, and the lists of questions and customer words.
import type { ReactNode } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { ImagePick } from "@/modules/settings/ui/image-pick";
import {
  FILL_WORDS,
  FIRST_QUESTIONS,
  PARTS,
  TEXTS,
  WEBSITE_LIMITS as L,
  type OwnPart,
  type PartKey,
  type TextKey,
  type WebsiteSettings,
  wrongWord,
  wrongWordText,
} from "@/lib/website";
import type { Change } from "./use-draft";

type Props = { site: WebsiteSettings; change: (patch: Change) => void };

function TextBox({
  label,
  hint,
  value,
  max,
  first,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  max: number;
  /** The first words. They come back when the box is empty. */
  first?: string;
  onChange: (v: string) => void;
}) {
  const wrong = wrongWord(value);
  const words = (Object.keys(FILL_WORDS) as (keyof typeof FILL_WORDS)[]).filter((w) => value.includes(`{${w}}`));
  const filled = words.map((w) => `{${w}} = ${FILL_WORDS[w]}. The system fills it in.`);
  const Box = max > 130 ? Textarea : Input;
  return (
    <Field label={label} hint={[hint, ...filled].filter(Boolean).join(" ")} error={wrong && wrongWordText(wrong)}>
      <Box value={value} maxLength={max} placeholder={first} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function PartTexts({ part, site, change }: Props & { part: PartKey }) {
  const keys = Object.keys(PARTS[part].fields).map((f) => `${part}.${f}` as TextKey);
  const isChanged = keys.some((k) => site.texts[k] && site.texts[k] !== TEXTS[k].text);
  const setTexts = (texts: WebsiteSettings["texts"]) => change({ texts: { ...site.texts, ...texts } });
  return (
    <>
      {keys.map((k) => (
        <TextBox
          key={k}
          label={TEXTS[k].label}
          hint={TEXTS[k].hint}
          max={TEXTS[k].max}
          first={TEXTS[k].text}
          value={site.texts[k] ?? TEXTS[k].text}
          onChange={(v) => setTexts({ [k]: v })}
        />
      ))}
      {isChanged && (
        <FirstWords onClick={() => setTexts(Object.fromEntries(keys.map((k) => [k, undefined])))}>
          Use the first texts of this part again
        </FirstWords>
      )}
    </>
  );
}

function FirstWords({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={onClick}>
      {children}
    </Button>
  );
}

/** A list where lines can be added and taken away. */
function Lines<T>({
  name,
  items,
  max,
  empty,
  onChange,
  children,
}: {
  name: string;
  items: T[];
  max: number;
  empty: T;
  onChange: (items: T[]) => void;
  children: (item: T, set: (patch: Partial<T>) => void) => ReactNode;
}) {
  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={i} className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {name} {i + 1}
            </h3>
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash2 className="h-4 w-4" />}
              aria-label={`Remove ${name.toLowerCase()} ${i + 1}`}
              onClick={() => onChange(items.filter((_, n) => n !== i))}
            >
              Remove
            </Button>
          </div>
          {children(item, (patch) => onChange(items.map((x, n) => (n === i ? { ...x, ...patch } : x))))}
        </div>
      ))}
      {items.length < max ? (
        <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => onChange([...items, empty])}>
          Add {name.toLowerCase()}
        </Button>
      ) : (
        <p className="text-sm text-slate-500">You can have {max}, not more.</p>
      )}
    </div>
  );
}

export function QuestionList({ site, change }: Props) {
  return (
    <>
      <p className="text-sm text-slate-500">
        These questions also show on the Help page. A question without an answer does not show.
      </p>
      <Lines
        name="Question"
        items={site.questions ?? FIRST_QUESTIONS}
        max={L.questions}
        empty={{ q: "", a: "" }}
        onChange={(questions) => change({ questions })}
      >
        {(x, set) => (
          <>
            <TextBox label="Question" value={x.q} max={L.question} onChange={(q) => set({ q })} />
            <TextBox label="Answer" value={x.a} max={L.answer} onChange={(a) => set({ a })} />
          </>
        )}
      </Lines>
      {site.questions && (
        <FirstWords onClick={() => change({ questions: null })}>Use the first questions again</FirstWords>
      )}
    </>
  );
}

export function OwnBoxes({ id, site, change }: Props & { id: string }) {
  const own = site.own.find((o) => o.id === id);
  if (!own) return null;
  const set = (patch: Partial<OwnPart>) =>
    change((now) => ({ own: now.own.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));
  return (
    <>
      <ImagePick
        label="Picture (you can leave it empty)"
        value={own.image}
        onChange={(image) => set({ image })}
        hint="It shows next to the text. On a phone it shows under the text."
      />
      <TextBox label="Title" value={own.title} max={L.ownTitle} onChange={(title) => set({ title })} />
      <TextBox label="Text" value={own.text} max={L.ownText} onChange={(text) => set({ text })} />
    </>
  );
}

export function ReviewList({ site, change }: Props) {
  return (
    <>
      <p className="text-sm text-slate-500">
        Use only real words of real customers, and ask them first. With no words here, customers do not see this part.
      </p>
      <Lines
        name="Customer"
        items={site.reviews}
        max={L.reviews}
        empty={{ name: "", city: "", text: "" }}
        onChange={(reviews) => change({ reviews })}
      >
        {(x, set) => (
          <>
            <TextBox label="What they say" value={x.text} max={L.review} onChange={(text) => set({ text })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <TextBox label="Name" value={x.name} max={L.name} onChange={(name) => set({ name })} />
              <TextBox label="City" value={x.city} max={L.name} onChange={(city) => set({ city })} />
            </div>
          </>
        )}
      </Lines>
    </>
  );
}
