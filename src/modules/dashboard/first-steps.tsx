"use client";
// A new company has nothing yet, and the first shipment needs many things in the right order. This list shows them.
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { useCanOpen } from "@/components/can-open";
import { clsx } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as DashboardGet } from "@/app/api/v1/dashboard/route";

type Setup = NonNullable<ApiData<typeof DashboardGet>["setup"]>;

export function FirstSteps({ setup: s }: { setup: Setup }) {
  const canOpen = useCanOpen();
  const steps = [
    { title: "Add a country", text: "Its money and phone code.", href: "/places?tab=countries", ok: s.countries > 0 },
    { title: "Add 2 cities", text: "Items go from one city to another.", href: "/places?tab=cities", ok: s.cities > 1 },
    {
      title: "Add a branch in 2 cities",
      text: "One to send, one to pick up.",
      href: "/places",
      ok: s.branchCities > 1,
    },
    {
      title: "Add prices",
      text: "First the categories, like Small box. Then a price for each route.",
      href: "/prices",
      ok: s.categories > 0 && s.prices > 0,
    },
    { title: "Add your workers", text: "Each worker has a role and a branch.", href: "/workers", ok: s.workers > 0 },
    { title: "Save the first shipment", text: "Then this list goes away.", href: "/shipments/new", ok: false },
  ];
  const now = steps.findIndex((x) => !x.ok);
  return (
    <section className="card mb-4 overflow-hidden" data-testid="first-steps">
      <h2 className="border-b border-slate-200 px-4 py-3 font-semibold dark:border-slate-800">First steps</h2>
      <ol className="divide-y divide-slate-100 dark:divide-slate-800">
        {steps.map((x, i) => (
          <li key={x.title} className={clsx("flex items-center gap-3 px-4 py-3", i === now && "tint-blue")}>
            <span
              className={clsx(
                "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                x.ok ? "bg-emerald-700 text-white" : "bg-slate-200 dark:bg-slate-700",
              )}
            >
              {x.ok ? <Check className="h-4 w-4" aria-label="Done" /> : i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={clsx("block text-sm", x.ok ? "text-slate-500" : "font-semibold")}>{x.title}</span>
              {!x.ok && <span className="block text-xs text-slate-500">{x.text}</span>}
            </span>
            {!x.ok && canOpen(x.href) && (
              <Link
                href={x.href}
                className="inline-flex items-center gap-1 whitespace-nowrap py-1.5 text-sm font-medium text-brand hover:underline"
                aria-label={`Open: ${x.title}`}
              >
                Open <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
