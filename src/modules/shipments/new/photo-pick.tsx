"use client";
// Take or pick a photo.
import { useState } from "react";
import { Trash2, Camera } from "lucide-react";
import { upload, errorText } from "@/lib/client";
import { clsx, useToast } from "@/components/ui";

export function PhotoPick({
  label,
  value,
  onChange,
  folder,
  small,
}: {
  label?: string;
  value: string | null;
  onChange: (v: string | null) => void;
  folder: "proof" | "items";
  small?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const what = small ? "photo of the box" : "photo";
  return (
    // Not a <label> around everything: a press on "Remove" would open the camera too.
    <div
      role="group"
      aria-label={label}
      className={clsx(small && "min-[401px]:max-sm:col-span-2 lg:max-xl:col-span-2")}
    >
      {label && <span className="label">{label}</span>}
      <div className="flex items-center gap-1">
        <label
          className={clsx(
            "relative inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 text-sm hover:bg-slate-50 dark:border-slate-600 dark:hover:bg-slate-800",
            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand",
            small ? "h-10 px-3" : "h-20",
          )}
        >
          {value ? (
            <img src={value} alt="" className={clsx("rounded object-cover", small ? "h-7 w-7" : "h-16 w-16")} />
          ) : (
            <Camera className="h-4 w-4 text-slate-400" />
          )}
          <span className="text-slate-600 dark:text-slate-300">
            {busy ? "Uploading..." : value ? "Change photo" : small ? "Photo" : "Take photo"}
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              // Empty it, so the same photo can be picked again after a problem.
              e.target.value = "";
              if (!f) return;
              setBusy(true);
              try {
                onChange(await upload(f, folder));
              } catch (err) {
                toast.error(errorText(err));
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {value && !busy && (
          <button
            type="button"
            data-change
            onClick={() => onChange(null)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950"
            aria-label={`Remove the ${what}`}
            title={`Remove the ${what}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
