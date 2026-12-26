"use client";
// "To do now" on Home: the list from todo.ts, with a button for each job.
import { useId } from "react";
import { CircleCheck } from "lucide-react";
import { useApp } from "@/components/app-context";
import { useCanOpen } from "@/components/can-open";
import { LinkButton, clsx } from "@/components/ui";
import { many } from "@/lib/plural";
import type { Todo } from "./todo";

type Row = { title: string; text: string; href: string; button: string; tone: string };

const RED = "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200";
const AMBER = "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200";
const BLUE = "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-200";

export function TodoCard({ list }: { list: Todo[] }) {
  const { dayText, can } = useApp();
  const canOpen = useCanOpen();
  const id = useId();
  const row = (t: Todo): Row => {
    switch (t.key) {
      case "money_past":
        return {
          title: "Finish the money check",
          text: t.count === 1 ? `${dayText(t.day!)} is not confirmed.` : `${t.count} days are not confirmed.`,
          href: `/money-check?day=${t.day}`,
          button: "Count",
          tone: RED,
        };
      case "money_today":
        return {
          title: "Count the money of today",
          text: `${many(t.count, "payment")} today.`,
          href: "/money-check",
          button: "Count",
          tone: BLUE,
        };
      case "requests":
        return {
          title: "Answer refunds and returns",
          text: `${many(t.count, "question")} waiting for an answer.`,
          href: "/requests",
          button: "Answer",
          tone: AMBER,
        };
      case "damage":
        return {
          title: "Answer damaged and lost boxes",
          text: `${many(t.count, "report")} waiting for an answer.`,
          href: "/damage",
          button: "Answer",
          tone: AMBER,
        };
      case "arrived":
        return {
          title: "Scan in at your branch",
          text: `${many(t.count, "item")} came from the airport.`,
          href: "/scan",
          button: "Scan in",
          tone: BLUE,
        };
      case "batch": {
        const names = t.names ?? [];
        const more = names.length - 3;
        return {
          title: "Make a flight batch",
          text: `${many(t.count, "item")} to ${names.slice(0, 3).join(", ")}${more > 0 ? ` and ${more} more` : ""}.`,
          href: "/batches",
          button: "Make batch",
          tone: AMBER,
        };
      }
      case "not_picked":
        return {
          title: can("pickup.do") ? "Call the receiver" : "Check items not picked up",
          text: `${many(t.count, "item")} not picked up for too long.`,
          href: "/shipments?status=NOT_PICKED_UP",
          button: "See items",
          tone: RED,
        };
      case "late":
        return {
          title: "Check late items",
          text: `${many(t.count, "item")} slower than normal.`,
          href: "/shipments?status=LATE",
          button: "See items",
          tone: RED,
        };
    }
  };
  const rows = list.map((t) => ({ ...row(t), key: t.key, count: t.count })).filter((r) => canOpen(r.href));
  return (
    <section className="card overflow-hidden" aria-labelledby={id} data-testid="todo">
      <h2 id={id} className="border-b border-slate-200 px-4 py-3 text-sm font-semibold dark:border-slate-800">
        To do now
      </h2>
      {rows.length ? (
        // Two next to each other on a big screen. The lines are drawn by the 1px gap.
        <ul className="grid gap-px bg-slate-100 lg:grid-cols-2 dark:bg-slate-800">
          {rows.map((r, i) => (
            <li
              key={r.key}
              className={clsx(
                "flex items-center gap-3 bg-white px-3 py-2.5 sm:px-4 dark:bg-slate-900",
                i === rows.length - 1 && i % 2 === 0 && "lg:col-span-2",
              )}
            >
              <span
                className={clsx(
                  "grid h-10 min-w-10 shrink-0 place-items-center rounded-lg px-1.5 text-base font-bold",
                  r.tone,
                )}
                aria-hidden
              >
                {r.count > 999 ? "999+" : r.count}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-tight">{r.title}</span>
                <span className="block text-xs text-slate-500">{r.text}</span>
              </span>
              <LinkButton href={r.href} size="sm" variant="secondary" aria-label={`${r.button}: ${r.title}`}>
                {r.button}
              </LinkButton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
          <CircleCheck className="h-5 w-5 shrink-0 text-emerald-600" /> Nothing is waiting for you.
        </p>
      )}
    </section>
  );
}
