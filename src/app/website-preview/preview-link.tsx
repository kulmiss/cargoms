"use client";
import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Messages between the "Landing page" screen and the preview inside it. */
export type ToPreview = { refresh?: true; part?: string };
export type FromPreview = { pressed: string };

function goTo(key: string) {
  const part = document.querySelector<HTMLElement>(`[data-part="${CSS.escape(key)}"]`);
  const bar = document.querySelector("header")?.offsetHeight ?? 0;
  if (part) window.scrollTo({ top: part.offsetTop - bar, behavior: "smooth" });
}

/** Shows new changes, goes to the part that is open, and tells the screen which part was pressed. */
export function PreviewLink() {
  const router = useRouter();
  const [loading, load] = useTransition();
  /** The part to go to when the new page is there (it was moved, or it is new). */
  const next = useRef<string>(undefined);
  useEffect(() => {
    if (loading || !next.current) return;
    goTo(next.current);
    next.current = undefined;
  }, [loading]);
  useEffect(() => {
    const message = (e: MessageEvent<ToPreview>) => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      if (e.data.refresh) {
        next.current = e.data.part ?? next.current;
        load(() => router.refresh()); // keeps the place on the page
      } else if (e.data.part) goTo(e.data.part);
    };
    // Links and buttons do nothing here. "window" and "true": before the links of Next.js see the press.
    const press = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      const part = (e.target as Element).closest<HTMLElement>("[data-part]")?.dataset.part;
      if (part) window.parent.postMessage({ pressed: part } satisfies FromPreview, location.origin);
    };
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener("message", message);
    window.addEventListener("click", press, true);
    window.addEventListener("submit", stop, true);
    return () => {
      window.removeEventListener("message", message);
      window.removeEventListener("click", press, true);
      window.removeEventListener("submit", stop, true);
    };
  }, [router]);
  return null;
}
