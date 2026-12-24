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
import { SWRConfig, useSWRConfig } from "swr";
import { errorStatus, errorText } from "@/lib/client";

type Problem = { text: string; retry: () => void } | null;
const BACKGROUND = ["/alerts?count=1", "/incoming/ids"];
const Ctx = createContext<Problem>(null);
export const useLoadProblem = () => useContext(Ctx);

export function LoadProblemProvider({ children }: { children: ReactNode }) {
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
      onError: (e: unknown, key: string) => {
        // "Not allowed" is not a load problem: the page has its own words. The bell and the sound check run in the
        // background on every page, so they must not change what a page shows.
        const status = errorStatus(e);
        if (leaving.current || status === 401 || status === 403 || BACKGROUND.includes(key)) return;
        setBad((b) => ({ ...b, [key]: { text: errorText(e), path: now.current } }));
      },
      onSuccess: (_: unknown, key: string) =>
        setBad((b) => {
          if (!(key in b)) return b;
          const { [key]: _gone, ...rest } = b;
          return rest;
        }),
    }),
    [],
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
