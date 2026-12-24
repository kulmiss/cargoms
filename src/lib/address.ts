"use client";
// The search, filters, tab and page of a screen are kept in the address (for example /batches?q=ADD&page=2).
// So Back and a refresh bring the same screen again.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

/** The newest address of this page. Window steps in the browser history can hold an older one (see layers.tsx). */
let here = "";
const now = () => location.pathname + location.search;
export const rememberAddress = () => {
  here = now();
};

function put(query: URLSearchParams) {
  const text = query.toString();
  const url = location.pathname + (text ? `?${text}` : "");
  // Only our own marks for the Back button are kept (see layers.tsx and leave-guard.tsx). Next.js adds its own part.
  const { windowStep, underStep, leaveGuard } = window.history.state ?? {};
  try {
    window.history.replaceState({ windowStep, underStep, leaveGuard }, "", url + location.hash);
  } catch {} // Safari allows 100 changes in 30 seconds. The screen still works without the new address.
}

/** Change the address without loading the page again. */
export function setAddress(change: (query: URLSearchParams) => void) {
  const query = new URLSearchParams(location.search);
  change(query);
  put(query);
  rememberAddress();
}

/** Back closed a window, but the page stays: use the newest address again. An item that Back closed stays closed. */
export function restoreAddress() {
  const [path, query] = here.split("?");
  if (path !== location.pathname || here === now()) return;
  const next = new URLSearchParams(query);
  const open = new URLSearchParams(location.search).get("open");
  next.delete("open");
  if (open) next.set("open", open);
  put(next);
}

type InAddress<T extends string> = readonly [value: T, set: (v: T) => void, outside: number];

/**
 * Like useState for a text, but it is also in the address.
 * start = the value when the address says nothing. allowed = the only values we take from the address.
 * The third part counts how many times the address was changed by a link or by Back, and not by this page.
 */
export function useAddress(key: string, start: string): InAddress<string>;
export function useAddress<T extends string>(key: string, start: T, allowed: readonly T[]): InAddress<T>;
export function useAddress<T extends string>(key: string, start: T, allowed?: readonly T[]): InAddress<T> {
  const params = useSearchParams();
  const read = (query: { get: (k: string) => string | null }) => {
    const v = query.get(key) as T | null;
    return v === null || (allowed && !allowed.includes(v)) ? start : v;
  };
  const [value, setValue] = useState<T>(() => read(params));
  const [outside, setOutside] = useState(0);
  const last = useRef(value);
  const path = useRef<string | null>(null);
  useEffect(() => {
    path.current = location.pathname;
    // Wait a moment: when Back only closes a window or only asks "Leave without saving?", the older address is there
    // for a very short time (see restoreAddress). Without the wait, the page changed and typed text was lost.
    const t = setTimeout(() => {
      const v = read(new URLSearchParams(location.search));
      if (v === last.current || path.current !== location.pathname) return;
      last.current = v;
      setValue(v);
      setOutside((n) => n + 1);
    });
    return () => clearTimeout(t);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: T) => {
    if (v === last.current) return;
    last.current = v;
    setValue(v);
    // The person may be on the way to another page already.
    if (path.current !== location.pathname) return;
    setAddress((query) => (v === start ? query.delete(key) : query.set(key, v)));
  };
  return [value, set, outside];
}

/** A search box that is kept in the address. "text" = what is typed now, "ready" = the same, a moment after the last key. */
export function useAddressSearch(key = "q", wait = 250, onReady?: () => void) {
  const [ready, setReady, outside] = useAddress(key, "");
  const [text, setText] = useState(ready);
  useEffect(() => {
    if (outside) setText(ready);
  }, [outside]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (text === ready) return;
    const t = setTimeout(() => {
      setReady(text);
      onReady?.();
    }, wait);
    return () => clearTimeout(t);
  }, [text, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return { text, setText, ready };
}

/** The page number of a list, kept in the address. */
export function useAddressPage() {
  const [page, setPage] = useAddress("page", "1");
  return [Math.max(1, Math.floor(Number(page)) || 1), (n: number) => setPage(String(n))] as const;
}
