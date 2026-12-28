"use client";
// The short messages that come up and go away.
import { useState, createContext, useContext, useCallback, type ReactNode } from "react";
import clsx from "clsx";
import { CheckCircle2, AlertTriangle, Info } from "lucide-react";

// ---------- Toasts ----------
type Toast = { id: number; kind: "ok" | "error" | "info"; text: string };

const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});

export const useToast = () => {
  const push = useContext(ToastCtx);
  return {
    ok: (t: string) => push("ok", t),
    error: (t: string) => push("error", t),
    info: (t: string) => push("info", t),
  };
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    // It worked now, so an old error is not true any more. Before, the red one stayed next to "Saved.".
    setList((l) => [...(kind === "ok" ? l.filter((t) => t.kind !== "error") : l).slice(-3), { id, kind, text }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), kind === "error" ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {/* The messages are at the top: at the bottom they covered the Save button of a window. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed left-1/2 top-3 z-[60] flex w-[92vw] max-w-sm -translate-x-1/2 flex-col gap-2"
      >
        {list.map((t) => (
          <div
            key={t.id}
            className={clsx(
              "pointer-events-auto flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm text-white shadow-lg animate-pop-in",
              t.kind === "ok" ? "bg-emerald-700" : t.kind === "error" ? "bg-red-600" : "bg-slate-800",
            )}
          >
            {t.kind === "ok" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : t.kind === "error" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
