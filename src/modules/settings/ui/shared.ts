"use client";
// Used by more than one tab of the Settings page.
import { useState } from "react";
import { api, errorText } from "@/lib/client";
import { useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as SettingsGet } from "@/app/api/v1/settings/route";

export type Settings = ApiData<typeof SettingsGet>;

export function useSave(onSaved: () => void) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async (body: unknown, reload = false) => {
    setBusy(true);
    try {
      await api("/settings", { method: "PATCH", body });
      toast.ok("Saved.");
      onSaved();
      if (reload) setTimeout(() => location.reload(), 400);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, save };
}

// An empty box is sent as "nothing" (null), so the server asks for a number. Before, Number("") made it 0:
// an empty "Auto logout" box quietly turned auto logout off.
export const numberOrEmpty = (v: number | string) => (String(v).trim() === "" ? null : Number(v));
