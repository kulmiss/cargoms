"use client";
// Pick one picture for the look of the company: the logo, the login picture, the top of the landing page.
import { useEffect, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { upload, errorText } from "@/lib/client";
import { Button, Field, useToast } from "@/components/ui";

export function ImagePick({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  // An upload takes some seconds, and people go on typing. The newest onChange knows what they typed.
  // Before, the old one put back the texts from the moment that the upload began.
  const newest = useRef(onChange);
  useEffect(() => {
    newest.current = onChange;
  });
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-3">
        <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
          {value ? (
            <img src={value} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="text-xs text-slate-500">None</span>
          )}
        </div>
        <label className="relative inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand">
          <Upload className="h-4 w-4" /> {busy ? "Uploading..." : "Upload"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = ""; // so the same picture can be picked again after a problem
              if (!f) return;
              setBusy(true);
              try {
                const url = await upload(f, "branding");
                newest.current(url);
              } catch (err) {
                toast.error(errorText(err));
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {value && (
          <Button data-change variant="ghost" size="sm" onClick={() => onChange("")} icon={<X className="h-4 w-4" />}>
            Remove
          </Button>
        )}
      </div>
    </Field>
  );
}
