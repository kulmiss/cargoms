"use client";
// Sound and pop-up when new items start coming to my branch.
// It runs on every page (see components/shell.tsx), not only on "Coming to my branch".
import { useEffect, useRef, useSyncExternalStore } from "react";
import useSWR from "swr";
import { backgroundFetcher } from "@/lib/client";
import { beep } from "@/lib/sound";
import { useApp } from "@/components/app-context";
import { useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as IncomingIdsGet } from "@/app/api/v1/incoming/ids/route";

const KEY = "incoming-sound"; // kept on this computer. "off" = no sound
const EVENT = "incoming-sound-change";

const listen = (f: () => void) => {
  window.addEventListener(EVENT, f);
  window.addEventListener("storage", f);
  return () => {
    window.removeEventListener(EVENT, f);
    window.removeEventListener("storage", f);
  };
};
const isSoundOn = () => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};

export function useIncomingSound() {
  const on = useSyncExternalStore(listen, isSoundOn, () => true);
  const set = (v: boolean) => {
    try {
      localStorage.setItem(KEY, v ? "on" : "off");
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  return [on, set] as const;
}

/** Tells the worker when an id is in the list that was not there before. `scope` = the branch we look at. */
export function useNewItems(ids: string[] | undefined, scope: string) {
  const seen = useRef<{ scope: string; ids: Set<string> } | null>(null);
  const toast = useToast();
  useEffect(() => {
    if (!ids) return;
    if (seen.current?.scope === scope) {
      const fresh = ids.filter((i) => !seen.current!.ids.has(i)).length;
      if (fresh) {
        const text = `${fresh === 1 ? "1 new item is" : `${fresh} new items are`} coming to your branch.`;
        if (isSoundOn()) beep("alert");
        toast.info(text);
        if (typeof Notification !== "undefined" && Notification.permission === "granted")
          try {
            new Notification("New items coming", { body: text });
          } catch {} // Android phones do not allow this kind of pop-up
      }
    }
    seen.current = { scope, ids: new Set(ids) };
  }, [ids, scope]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** For a worker with a branch. A person of all branches gets the sound on the "Coming to my branch" page only. */
export function IncomingWatcher() {
  const { user, can, on } = useApp();
  const active = !!user.branchId && on("incoming") && can("batches.view");
  const { data } = useSWR<ApiData<typeof IncomingIdsGet>>(active ? "/incoming/ids" : null, backgroundFetcher, {
    refreshInterval: 30_000,
    refreshWhenHidden: true, // the sound must also come when the worker looks at another tab
  });
  useNewItems(data?.ids, user.branchId ?? "");
  return null;
}
