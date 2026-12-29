"use client";
import { useEffect, useRef, useState } from "react";
import { api, errorText } from "@/lib/client";
import type { ApiData } from "@/lib/api-types";
import type { WebsiteSettings } from "@/lib/website";
import type { GET as WebsiteGet } from "@/app/api/v1/website/route";

export type Website = ApiData<typeof WebsiteGet>;

/** What changes. A function gets the newest texts: for a picture that comes some seconds later, when more was typed. */
export type Change = Partial<WebsiteSettings> | ((now: WebsiteSettings) => Partial<WebsiteSettings>);

/** The last save. The page waits for it before it reads the draft again (someone leaves and comes back fast). */
let lastSave: Promise<unknown> = Promise.resolve();
export const readWebsite = () => lastSave.then(() => api<Website>("/website"));

/** Keeps the draft, and saves it by itself a moment after each change. One save at a time, so the newest one stays. */
export function useDraft(start: Website) {
  const [site, setSite] = useState(start.draft);
  const [changed, setChanged] = useState(start.changed);
  const [canGoBack, setCanGoBack] = useState(start.canGoBack);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  /** Goes up after each save, so the preview knows that there is something new. */
  const [saves, setSaves] = useState(0);
  const now = useRef(site);
  const open = useRef(false); // something is not saved yet
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Saves now, if there is something to save. false = it did not work. */
  const save = (): Promise<boolean> => {
    clearTimeout(timer.current);
    const next = lastSave.then(async () => {
      if (!open.current) return true;
      open.current = false;
      try {
        const r = await api<Website>("/website", { method: "PUT", body: now.current });
        setChanged(r.changed);
        setProblem("");
        setSaves((n) => n + 1);
        return true;
      } catch (e) {
        open.current = true;
        setProblem(errorText(e));
        return false;
      } finally {
        setSaving(false);
      }
    });
    lastSave = next;
    return next;
  };

  const change = (patch: Change) => {
    now.current = { ...now.current, ...(typeof patch === "function" ? patch(now.current) : patch) };
    setSite(now.current);
    open.current = true;
    setSaving(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 600);
  };

  const publish = async () => {
    if (!(await save())) return false;
    const r = await api<Website>("/website/publish", { method: "POST" });
    setChanged(r.changed);
    setCanGoBack(r.canGoBack);
    return true;
  };

  /** Go back to another version. What was typed just before is lost: that is what the person asks for. */
  const goBack = async (to: "last" | "live" | "first") => {
    clearTimeout(timer.current);
    await lastSave;
    const r = await api<Website>("/website/back", { body: { to } }).catch((e) => {
      void save(); // it did not work, so keep what was typed
      throw e;
    });
    open.current = false;
    now.current = r.draft;
    setSite(r.draft);
    setChanged(r.changed);
    setCanGoBack(r.canGoBack);
    setSaving(false);
    setProblem("");
    setSaves((n) => n + 1);
  };

  const saveNow = useRef(save);
  useEffect(() => {
    saveNow.current = save;
  });
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (open.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("beforeunload", unload);
      void saveNow.current();
    };
  }, []);

  return { site, change, changed, canGoBack, saving, problem, saves, save, publish, goBack };
}
