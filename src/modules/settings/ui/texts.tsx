"use client";
// Settings, tab Messages: the words of each message.
import { useState } from "react";
import { Alert, Button, Field, Textarea } from "@/components/ui";
import { companyName } from "@/lib/company";
import { type Settings, useSave } from "@/modules/settings/ui/shared";

const TEXT_LABELS: Record<string, string> = {
  savedSender: "1. Saved — to the sender",
  savedReceiver: "1. Saved — to the receiver (no sender name)",
  ready: "2. Ready to pick up — to the receiver",
  pickedUp: "3. Picked up — to the sender",
  returned: "Item goes back — to the sender",
  reminder: "Pick up reminder — to the receiver (only if reminders are on)",
  resetCode: "Password reset code — to the worker",
};

export function Texts({
  s,
  defaults,
  onSaved,
}: {
  s: Settings["settings"];
  defaults: Settings["defaults"];
  onSaved: () => void;
}) {
  const [t, setT] = useState<Record<string, string>>(s.messageTexts);
  const defaultTexts: Record<string, string> = defaults.messageTexts;
  const { busy, save } = useSave(onSaved);
  return (
    <div className="card max-w-3xl space-y-4 p-5">
      <Alert>
        You can use these words in the texts: <b>{"{company}"}</b>, <b>{"{code}"}</b>, <b>{"{branch}"}</b>,{" "}
        <b>{"{link}"}</b>, <b>{"{phone}"}</b> (branch phone). Keep each text short: one SMS is 160 letters.
      </Alert>
      {Object.keys(TEXT_LABELS).map((k) => {
        const len = t[k]
          .replaceAll("{company}", companyName(s.branding?.name))
          .replaceAll("{code}", "ADD-48213")
          .replaceAll("{branch}", "Bole Branch")
          .replaceAll("{link}", "https://cms.et/t/ADD-48213")
          .replaceAll("{phone}", "+251111234567").length;
        return (
          <Field
            key={k}
            label={TEXT_LABELS[k]}
            hint={
              <span className={len > 160 ? "text-red-600" : ""}>
                About {len} letters {len > 160 ? "— too long for one SMS" : ""}
              </span>
            }
          >
            <div className="flex gap-2">
              <Textarea rows={2} maxLength={500} value={t[k]} onChange={(e) => setT({ ...t, [k]: e.target.value })} />
              <Button
                data-change
                variant="ghost"
                size="sm"
                aria-label={`Reset: ${TEXT_LABELS[k]}`}
                onClick={() => setT({ ...t, [k]: defaultTexts[k] })}
              >
                Reset
              </Button>
            </div>
          </Field>
        );
      })}
      <div className="flex justify-end">
        <Button loading={busy} onClick={() => save({ messageTexts: t })}>
          Save texts
        </Button>
      </div>
    </div>
  );
}
