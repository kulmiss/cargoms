"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { PartKey } from "@/lib/website";

/** Messages between the "Landing page" screen and the preview inside it. */
export type ToPreview = { refresh?: true; part?: PartKey };
export type FromPreview = { pressed: string };

/** Shows new changes, goes to the part that is open, and tells the screen which part was pressed. */
export function PreviewLink() {
  const router = useRouter();
  useEffect(() => {
    const message = (e: MessageEvent<ToPreview>) => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      if (e.data.refresh) router.refresh(); // keeps the place on the page
      if (e.data.part) {
        const part = document.querySelector<HTMLElement>(`[data-part="${CSS.escape(e.data.part)}"]`);
        const bar = document.querySelector("header")?.offsetHeight ?? 0;
        if (part) window.scrollTo({ top: part.offsetTop - bar, behavior: "smooth" });
      }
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
