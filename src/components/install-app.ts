"use client";
// Chrome on Android tells the page once that it can be put on the phone as an app. We keep that message, so the menu can
// show a button for it. iPhones have no such message: there it goes with Share > "Add to Home Screen" (see Help).
import { useSyncExternalStore } from "react";

type InstallEvent = Event & { prompt: () => Promise<unknown> };
let saved: InstallEvent | null = null;
const listeners = new Set<() => void>();
const set = (e: InstallEvent | null) => {
  saved = e;
  listeners.forEach((f) => f());
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // no bar from the browser itself in the middle of the work
    set(e as InstallEvent);
  });
  window.addEventListener("appinstalled", () => set(null));
}

/** Opens the question of the phone. null = it is an app already, or this phone cannot do it with a button. */
export function useInstall() {
  const e = useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => saved,
    () => null,
  );
  return e
    ? () => {
        set(null); // the browser lets us ask only one time with the same message
        void e.prompt();
      }
    : null;
}
