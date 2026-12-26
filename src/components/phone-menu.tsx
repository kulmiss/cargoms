"use client";
// Phones and tablets: the menu comes up from the bottom, near the thumb, with one big button for each page.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Download, Search, X } from "lucide-react";
import { clsx } from "./ui";
import type { NAV } from "./nav";
import { useApp } from "./app-context";
import { keepTabInside, useFocusInside } from "./layers";
import { useInstall } from "./install-app";

export function PhoneMenu({
  groups,
  onSearch,
  onClose,
}: {
  groups: typeof NAV;
  onSearch: () => void;
  onClose: () => void;
}) {
  const path = usePathname();
  const { branding } = useApp();
  const install = useInstall();
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(typeof document === "undefined" ? null : document.activeElement);
  useFocusInside(box, before.current);
  return (
    <div className="no-print fixed inset-0 z-40 flex flex-col justify-end lg:hidden">
      <div className="absolute inset-0 animate-fade-in bg-slate-950/50" onClick={onClose} />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        onKeyDown={keepTabInside}
        className="relative flex max-h-[85dvh] flex-col rounded-t-2xl bg-white shadow-2xl outline-none animate-slide-up short:max-h-[96dvh] dark:bg-slate-950"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
          <button
            onClick={onSearch}
            className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900"
          >
            <Search className="h-4 w-4 shrink-0" /> <span className="truncate">Search...</span>
          </button>
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="All pages" className="space-y-4 overflow-y-auto overscroll-contain p-3 pb-6">
          {groups.map((g) => (
            <section key={g.label}>
              <h2 className="mb-1.5 text-[13px] font-semibold">{g.label}</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-2">
                {g.items.map((i) => {
                  const on = path === i.href;
                  return (
                    <Link
                      key={i.href}
                      href={i.href}
                      // Speed: no prefetch. This menu shows every page at once, and most of them nobody opens.
                      prefetch={false}
                      onClick={() => on && onClose()}
                      aria-current={on ? "page" : undefined}
                      className={clsx(
                        "flex min-h-20 min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-center text-xs font-medium leading-tight transition active:scale-[.97]",
                        on ? "bg-brand text-white" : "bg-slate-100 dark:bg-slate-900",
                      )}
                    >
                      <i.icon className={clsx("h-6 w-6 shrink-0", !on && "text-brand")} />
                      <span className="max-w-full [overflow-wrap:anywhere]">{i.label}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
          {install && (
            <button
              onClick={install}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-medium dark:border-slate-700"
            >
              <Download className="h-5 w-5 text-brand" /> Put {branding.name} on this phone
            </button>
          )}
        </nav>
      </div>
    </div>
  );
}
