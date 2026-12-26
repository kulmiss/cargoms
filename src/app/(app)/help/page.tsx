"use client";
import { useAddressSearch } from "@/lib/address";
import Link from "next/link";
import { useMemo } from "react";
import { BookOpen, ChevronDown, AlertTriangle, Lightbulb, ArrowRight } from "lucide-react";
import { useApp } from "@/components/app-context";
import { needsTwoStepRole } from "@/lib/permissions";
import { Empty, PageHeader, SearchBox } from "@/components/ui";
import { topicsFor, topicText, type HelpBlock, type HelpTopic } from "@/modules/help/content";

export default function HelpPage() {
  const { user, can, on, branding } = useApp();
  const { text: q, setText: setQ } = useAddressSearch();
  // Strong accounts (they log in with a second code) see the owner help too.
  const isOwner = needsTwoStepRole(user);
  const topics = useMemo(
    () => topicsFor({ can, on, isOwner, company: branding.name }),
    [can, on, isOwner, branding.name],
  );
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length
    ? topics.filter((t) => {
        const text = topicText(t);
        return words.every((w) => text.includes(w));
      })
    : topics;
  const general = shown.filter((t) => t.part === "general");
  const mine = shown.filter((t) => t.part === "role");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Help"
        sub={`How to use the system. You see the help for everyone, and the help for your work as ${user.roleName}.`}
      />
      <SearchBox
        value={q}
        onChange={setQ}
        placeholder="Search the help, like: password, scan, refund"
        className="mb-5"
      />
      {shown.length === 0 && (
        <Empty
          icon={<BookOpen className="h-8 w-8" />}
          title="Nothing found"
          text="Try another word, or ask your branch manager."
        />
      )}
      {general.length > 0 && <Part title="For everyone" topics={general} open={words.length > 0} />}
      {mine.length > 0 && <Part title={`For your work: ${user.roleName}`} topics={mine} open={words.length > 0} />}
    </div>
  );
}

function Part({ title, topics, open }: { title: string; topics: HelpTopic[]; open: boolean }) {
  return (
    <section className="mb-6" aria-label={title}>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</h2>
      <div className="space-y-2">
        {topics.map((t) => (
          <Topic key={t.id + String(open)} t={t} open={open} />
        ))}
      </div>
    </section>
  );
}

function Topic({ t, open }: { t: HelpTopic; open: boolean }) {
  return (
    <details id={t.id} open={open} className="card group">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{t.title}</div>
          <div className="text-sm text-slate-500 dark:text-slate-400">{t.sub}</div>
        </div>
        <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-slate-100 p-4 text-sm leading-relaxed dark:border-slate-800">
        {t.blocks.map((b, i) => (
          <Block key={i} b={b} />
        ))}
        {t.page && (
          <Link
            href={t.page.href}
            className="tap inline-flex items-center gap-1 font-medium text-brand hover:underline"
          >
            {t.page.label} <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </details>
  );
}

function Block({ b }: { b: HelpBlock }) {
  if ("p" in b) return <p>{b.p}</p>;
  if ("steps" in b)
    return (
      <ol className="list-decimal space-y-1 pl-5">
        {b.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    );
  if ("list" in b)
    return (
      <ul className="list-disc space-y-1 pl-5">
        {b.list.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    );
  if ("words" in b) {
    return (
      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {b.words.map(([w, m]) => (
          <div key={w} className="grid gap-1 p-2.5 sm:grid-cols-[160px_1fr]">
            <dt className="font-semibold">{w}</dt>
            <dd className="text-slate-600 dark:text-slate-300">{m}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if ("tip" in b) return <Note kind="tip" text={b.tip} />;
  return <Note kind="warn" text={b.warn} />;
}

function Note({ kind, text }: { kind: "tip" | "warn"; text: string }) {
  const tip = kind === "tip";
  const Icon = tip ? Lightbulb : AlertTriangle;
  return (
    <div
      className={
        tip
          ? "flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
          : "flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
      }
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div>
        <span className="sr-only">{tip ? "Tip: " : "Be careful: "}</span>
        {text}
      </div>
    </div>
  );
}
