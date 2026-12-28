"use client";
// "Please wait, the system is being updated": on top of every staff screen while nobody may save.
// The page under it stays as it is, so a half-filled form is not lost.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSWRConfig } from "swr";
import { Loader2 } from "lucide-react";
import { onUpdating } from "@/lib/client";

const ASK_AGAIN = 4000;

/** Open again = the app answers, and it does not say "updating". During the restart there is no answer at all. */
async function isOpenAgain() {
  try {
    const r = await fetch("/api/health", { cache: "no-store" });
    const d = (await r.json()) as { ok?: boolean; updating?: boolean };
    return r.ok && d.ok === true && !d.updating;
  } catch {
    return false;
  }
}

export function UpdatingScreen() {
  const [on, setOn] = useState(false);
  const { mutate } = useSWRConfig();
  useEffect(() => {
    onUpdating(() => setOn(true));
    return () => void onUpdating(null);
  }, []);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(async () => {
      if (!(await isOpenAgain())) return;
      setOn(false);
      void mutate(() => true); // load the lists again
    }, ASK_AGAIN);
    return () => clearInterval(t);
  }, [on, mutate]);
  if (!on) return null;
  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="updating-title"
      className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="card w-full max-w-sm p-6 text-center shadow-xl">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-brand" />
        <h2 id="updating-title" className="mt-3 text-lg font-semibold">
          Updating, please wait
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          The system gets a new version. This takes a few minutes. Do not close this page: what you typed stays here.
        </p>
      </div>
    </div>,
    document.body,
  );
}
