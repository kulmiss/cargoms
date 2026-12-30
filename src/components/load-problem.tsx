"use client";
// When the server or the internet does not work, the lists cannot load. Before, the person saw grey bars for ever.
// Every useSWR in the staff screens tells us here when it fails and when it works again.
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { preload } from "react-dom";
import { SWRConfig, useSWRConfig, type Middleware } from "swr";
import { apiAddress, errorStatus, errorText } from "@/lib/client";

type Problem = { text: string; retry: () => void } | null;
const BACKGROUND = ["/alerts?count=1", "/incoming/ids"];
/** The search window has its own words. Its problem is not a problem of the page behind it. */
const isSearch = (key: string) => key.startsWith("/search?");
const address = (key: string) => key.split("?")[0];
const Ctx = createContext<Problem>(null);
export const useLoadProblem = () => useContext(Ctx);

/**
 * Speed: the first page comes from the server. While it is made, we already know what each useSWR will ask, so we tell
 * the browser to get it now. Before, the browser asked only after all the code of the page was there and had started.
 * The browser uses that answer when useSWR asks for the same address.
 * Not for Safari: it does not use the early answer and asks again (usesEarlyAnswers).
 * Not for the bell and the sound check: they are not what the person waits for.
 */
const askEarly: Middleware = (useNext) => (key, fn, config) => {
  if (typeof window === "undefined") {
    const path = typeof key === "function" ? null : key;
    if (typeof path === "string" && path.startsWith("/") && !BACKGROUND.includes(path))
      preload(apiAddress(path), { as: "fetch", crossOrigin: "anonymous" });
  }
  return useNext(key, fn, config);
};

export function LoadProblemProvider({ early, children }: { early: boolean; children: ReactNode }) {
  const path = usePathname();
  // Each problem keeps the page it came from, and we show only the problems of the page that is open.
  // Do not clear the list in an effect instead: with no internet the load fails before that effect runs,
  // so the new problem was cleared too, and the gray bars stayed for ever.
  const [all, setBad] = useState<Record<string, { text: string; path: string }>>({});
  const now = useRef(path);
  useLayoutEffect(() => {
    now.current = path;
  }, [path]);
  const bad = useMemo(() => Object.fromEntries(Object.entries(all).filter(([, b]) => b.path === path)), [all, path]);
  const leaving = useRef(false);
  useEffect(() => {
    // Leaving the page stops the loads. That is not a problem to show.
    const hide = () => (leaving.current = true);
    // The browser can show the same page again (Back button).
    const show = () => (leaving.current = false);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
    };
  }, []);
  const config = useMemo(
    () => ({
      use: early ? [askEarly] : [],
      onError: (e: unknown, key: string) => {
        // "Not allowed" is not a load problem: the page has its own words. The bell and the sound check run in the
        // background on every page, so they must not change what a page shows.
        const status = errorStatus(e);
        if (leaving.current || status === 401 || status === 403) return;
        if (BACKGROUND.includes(key) || isSearch(key)) return;
        setBad((b) => ({ ...b, [key]: { text: errorText(e), path: now.current } }));
      },
      onSuccess: (_: unknown, key: string) =>
        setBad((b) => {
          // Also the same list with other filters. Nobody waits for that one any more, but its problem stayed: each
          // window that opened later said "This did not load" while it was loading.
          const rest = Object.entries(b).filter(([k]) => address(k) !== address(key));
          return rest.length === Object.keys(b).length ? b : Object.fromEntries(rest);
        }),
    }),
    [early],
  );
  return (
    <SWRConfig value={config}>
      <Give bad={bad}>{children}</Give>
    </SWRConfig>
  );
}

function Give({ bad, children }: { bad: Record<string, { text: string }>; children: ReactNode }) {
  const { mutate } = useSWRConfig();
  const value = useMemo<Problem>(() => {
    const keys = Object.keys(bad);
    return keys.length ? { text: bad[keys[0]].text, retry: () => keys.forEach((k) => void mutate(k)) } : null;
  }, [bad, mutate]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
