"use client";
// Tabs, the search box, and wide things that slide sideways.
import { useEffect, useState, useRef, type ReactNode } from "react";
import clsx from "clsx";
import { Search, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  wrap,
}: {
  tabs: { key: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  wrap?: boolean; // many tabs: use more lines, so no tab is hidden at the side
}) {
  // On a phone not all tabs fit. Slide the bar so the open tab is always fully on the screen.
  const bar = useRef<HTMLDivElement>(null);
  // Some tabs are outside the screen: an arrow at that side says so. A tap on it slides the bar.
  const [hid, setHid] = useState({ left: false, right: false });
  const look = () => {
    const el = bar.current;
    if (!el) return;
    const left = el.scrollLeft > 8;
    const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 8;
    setHid((h) => (h.left === left && h.right === right ? h : { left, right }));
  };
  useEffect(() => {
    look();
    const seen = new ResizeObserver(look);
    if (bar.current) seen.observe(bar.current);
    return () => seen.disconnect();
  }, [tabs.length]);
  useEffect(() => {
    const el = bar.current;
    const on = el?.querySelector<HTMLElement>("[data-open]");
    if (!el || !on) return;
    const [left, right] = [on.offsetLeft - el.offsetLeft, on.offsetLeft - el.offsetLeft + on.offsetWidth];
    if (left < el.scrollLeft) el.scrollLeft = left - 24;
    else if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth + 24;
  }, [value, tabs.length]);
  const arrow = (right: boolean) => (
    // Not for the keyboard and screen readers: the arrow keys already go to every tab.
    <button
      type="button"
      tabIndex={-1}
      aria-hidden
      data-testid={right ? "tabs-right" : "tabs-left"}
      onClick={() => bar.current?.scrollBy({ left: right ? 160 : -160, behavior: "smooth" })}
      className={clsx(
        "absolute inset-y-0 flex w-12 items-center from-slate-100 from-50% to-transparent text-slate-600 dark:from-slate-950 dark:text-slate-300",
        right ? "right-0 justify-end bg-linear-to-l" : "left-0 justify-start bg-linear-to-r",
      )}
    >
      {right ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
    </button>
  );
  return (
    <div className="relative mb-4">
      <div
        ref={bar}
        onScroll={look}
        role="tablist"
        // One Tab key press goes to the open tab. The arrow keys go to the tab next to it.
        onKeyDown={(e) => {
          const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const i = tabs.findIndex((t) => t.key === value);
          const next = (i + step + tabs.length) % tabs.length;
          onChange(tabs[next].key);
          bar.current?.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
        }}
        className={clsx(
          "flex gap-1 border-b border-slate-200 dark:border-slate-800",
          wrap ? "flex-wrap" : "overflow-x-auto",
        )}
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={value === t.key}
            tabIndex={value === t.key ? 0 : -1}
            data-open={value === t.key || undefined}
            onClick={() => onChange(t.key)}
            className={clsx(
              "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition",
              value === t.key
                ? "border-brand text-brand"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {hid.left && arrow(false)}
      {hid.right && arrow(true)}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder = "Search...",
  className,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div data-search className={clsx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        className="input truncate pl-9"
        aria-label={placeholder}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

/** A wide table. When a part is outside the screen, a line says that you can slide it (scroll bars are hidden in the app). */
export function SideScroll({
  children,
  className,
  outer,
}: {
  children: ReactNode;
  className?: string;
  outer?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const [wide, setWide] = useState(false);
  const [tall, setTall] = useState(false);
  const look = () => {
    const el = box.current;
    if (!el) return;
    setWide(el.scrollWidth - el.clientWidth > 8);
    setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
    setTall(el.scrollHeight - el.clientHeight > 8);
  };
  useEffect(() => {
    look();
    const seen = new ResizeObserver(look);
    if (box.current) seen.observe(box.current);
    if (box.current?.firstElementChild) seen.observe(box.current.firstElementChild);
    return () => seen.disconnect();
  }, []);
  return (
    <div className={outer}>
      {/* At the end of the table the line is empty, but it keeps its room. Else the list jumps up under the finger. */}
      {wide && (
        <div
          className={clsx(
            "flex items-center justify-end gap-1.5 px-3 py-1.5 text-xs text-slate-500",
            !more && "invisible",
          )}
          data-testid="slide-hint"
        >
          Slide to see more <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </div>
      )}
      {/* The keyboard can stop here, so the arrow keys move the table. Before, not when it was only long (reports). */}
      <div
        ref={box}
        onScroll={look}
        tabIndex={wide || tall ? 0 : undefined}
        className={clsx("overflow-auto", className)}
      >
        {children}
      </div>
    </div>
  );
}
