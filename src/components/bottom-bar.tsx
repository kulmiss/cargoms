"use client";
// Phones and tablets: the pages a worker uses all day are at the bottom, near the thumb.
// Big screens show the side menu, so they do not need it.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { clsx } from "./ui";
import { NAV } from "./nav";
import { useCanOpen } from "./can-open";
import { useApp } from "./app-context";

/** The first pages of this list that the person may open. Short names: there is little room. */
const PAGES: { href: string; short?: string }[] = [
  { href: "/shipments/new", short: "New" },
  { href: "/pickup" },
  { href: "/trips" },
  { href: "/scan" },
  { href: "/shipments" },
  { href: "/money-check" },
  { href: "/reports" },
];

export function useBottomBar() {
  const canOpen = useCanOpen();
  const all = NAV.flatMap((g) => g.items);
  return PAGES.filter((p) => canOpen(p.href))
    .slice(0, 3)
    .map((p) => {
      const item = all.find((i) => i.href === p.href)!;
      return { ...item, short: p.short ?? item.label };
    });
}

const cell =
  "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[11px] font-medium leading-tight transition";

export function BottomBar({ onMenu, menuOpen }: { onMenu: () => void; menuOpen: boolean }) {
  const path = usePathname();
  const pages = useBottomBar();
  const { can, on } = useApp();
  // For a driver, Home is "My trips" (see app/(app)/page.tsx). One button is enough.
  const driver = on("drivers") && can("trips.drive") && !can("shipments.view");
  const home = NAV[0].items.find((i) => i.href === "/")!;
  return (
    <nav
      aria-label="Main pages"
      className="bottom-bar no-print fixed inset-x-0 bottom-0 z-30 flex h-16 border-t border-slate-200 bg-white lg:hidden short:hidden dark:border-slate-800 dark:bg-slate-900"
    >
      {[...(driver ? [] : [{ ...home, short: home.label }]), ...pages].map((i) => {
        const on = path === i.href;
        return (
          <Link
            key={i.href}
            href={i.href}
            prefetch
            aria-label={i.label}
            aria-current={on ? "page" : undefined}
            className={clsx(cell, on ? "text-brand" : "text-slate-600 dark:text-slate-300")}
          >
            <i.icon className="h-6 w-6 shrink-0" />
            <span className="max-w-full truncate">{i.short}</span>
          </Link>
        );
      })}
      <button onClick={onMenu} aria-expanded={menuOpen} className={clsx(cell, "text-slate-600 dark:text-slate-300")}>
        <Menu className="h-6 w-6 shrink-0" />
        <span>Menu</span>
      </button>
    </nav>
  );
}
