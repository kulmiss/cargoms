"use client";
// Settings, tab Rules: the numbers and the rules of the company.
import { useState } from "react";
import { onlyChanged } from "@/lib/client";
import { Alert, Button, Field, Input, Select, Textarea, Toggle } from "@/components/ui";
import { type Settings, useSave, numberOrEmpty } from "@/modules/settings/ui/shared";

/** The number fields hold text while the person types. */
type Boxes = {
  maxWeightKg: number | string;
  notPickedUpDays: number | string;
  reminderDays: number | string;
  summaryOn: boolean;
  summaryHour: number;
  backupMessage: boolean;
  backupFile: boolean;
  watchOnTelegram: boolean;
  accountantEmail: string;
  idleLogoutMinutes: number | string;
  calendar: string;
  lateFactor: number | string;
  forbidden: string;
};

/** The boxes, as the server wants them. */
const toSave = (f: Boxes) => ({
  maxWeightKg: numberOrEmpty(f.maxWeightKg),
  notPickedUpDays: numberOrEmpty(f.notPickedUpDays),
  reminderDays: numberOrEmpty(f.reminderDays),
  dailySummary: { on: f.summaryOn, hour: f.summaryHour },
  backupOnTelegram: { message: f.backupMessage, file: f.backupFile },
  watchOnTelegram: f.watchOnTelegram,
  accountantEmail: f.accountantEmail,
  idleLogoutMinutes: numberOrEmpty(f.idleLogoutMinutes),
  calendar: f.calendar,
  lateFactor: numberOrEmpty(f.lateFactor),
  forbiddenItems: f.forbidden
    .split("\n")
    .map((x: string) => x.trim())
    .filter(Boolean),
});

export function Rules({ s, info, onSaved }: { s: Settings["settings"]; info: Settings; onSaved: () => void }) {
  // What is saved, as this page knows it.
  const [start, setStart] = useState<Boxes>({
    maxWeightKg: s.maxWeightKg,
    notPickedUpDays: s.notPickedUpDays,
    reminderDays: s.reminderDays,
    summaryOn: s.dailySummary.on,
    summaryHour: s.dailySummary.hour,
    backupMessage: s.backupOnTelegram.message,
    backupFile: s.backupOnTelegram.file,
    watchOnTelegram: s.watchOnTelegram,
    accountantEmail: s.accountantEmail,
    idleLogoutMinutes: s.idleLogoutMinutes,
    calendar: s.calendar,
    lateFactor: s.lateFactor,
    forbidden: s.forbiddenItems.join("\n"),
  });
  const [f, setF] = useState(start);
  const { busy, save } = useSave(() => {
    setStart(f); // useSave keeps the boxes from the moment of the press
    onSaved();
  });
  const days = Number(f.reminderDays);
  const remindNow = days > 0 ? info.waitingDays.filter((d) => d >= days).length : 0;
  return (
    <div className="card max-w-2xl space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Max weight per box (kg)" hint="Workers get a warning above this.">
          <Input
            data-field="maxWeightKg"
            type="number"
            value={f.maxWeightKg}
            onChange={(e) => setF({ ...f, maxWeightKg: e.target.value })}
          />
        </Field>
        <Field label="Days before 'not picked up'" hint="After this many days at the branch, the owner is told.">
          <Input
            data-field="notPickedUpDays"
            type="number"
            value={f.notPickedUpDays}
            onChange={(e) => setF({ ...f, notPickedUpDays: e.target.value })}
          />
        </Field>
        <Field
          label="Pick up reminder after (days)"
          hint="One message to the receiver if the item still waits. Each message costs money. 0 = no reminder."
        >
          <Input
            data-field="reminderDays"
            type="number"
            min={0}
            value={f.reminderDays}
            onChange={(e) => setF({ ...f, reminderDays: e.target.value })}
          />
          {remindNow > 0 && (
            <Alert kind="warn" className="mt-2">
              {remindNow === 1 ? "1 item waits" : `${remindNow} items wait`} that long already.{" "}
              {remindNow === 1 ? "Its receiver gets" : "Their receivers get"} a message soon after you save.
            </Alert>
          )}
        </Field>
        <Field label="Auto logout after (minutes)" hint="If nobody uses the system. 0 = never.">
          <Input
            data-field="idleLogoutMinutes"
            type="number"
            value={f.idleLogoutMinutes}
            onChange={(e) => setF({ ...f, idleLogoutMinutes: e.target.value })}
          />
        </Field>
        <Field label="Calendar for dates">
          <Select data-field="calendar" value={f.calendar} onChange={(e) => setF({ ...f, calendar: e.target.value })}>
            <option value="gregorian">Normal (Gregorian)</option>
            <option value="ethiopian">Ethiopian</option>
          </Select>
        </Field>
        <Field label="Late item alert" hint="1.5 = alert when an item takes 1.5 times longer than normal on its route.">
          <Input
            data-field="lateFactor"
            type="number"
            step="0.1"
            value={f.lateFactor}
            onChange={(e) => setF({ ...f, lateFactor: e.target.value })}
          />
        </Field>
      </div>
      <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <div className="flex items-center gap-3">
          <Toggle
            checked={f.summaryOn}
            onChange={(v) => setF({ ...f, summaryOn: v })}
            label="Send me the day in one message"
          />
          <span className="text-sm font-medium">Send me the day in one message (Telegram, free)</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Every day: new items, picked up items, money taken, costs, and what waits for your answer.
        </p>
        {f.summaryOn && (
          <Field label="At what time? (Ethiopia time)" className="mt-3">
            <Select
              data-field="summaryHour"
              value={String(f.summaryHour)}
              onChange={(e) => setF({ ...f, summaryHour: Number(e.target.value) })}
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, "0")}:00
                </option>
              ))}
            </Select>
          </Field>
        )}
        {f.summaryOn && !info.telegramReady && (
          <Alert kind="warn" className="mt-3">
            Telegram is not set up yet, so nothing can be sent. The super admin can do it in Settings &gt; Telegram.
          </Alert>
        )}
      </div>
      <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <p className="text-sm font-semibold">More on Telegram (free)</p>
        <div>
          <div className="flex items-center gap-3">
            <Toggle
              checked={f.backupMessage}
              onChange={(v) => setF({ ...f, backupMessage: v })}
              label="Tell me when the daily backup worked"
            />
            <span className="text-sm font-medium">Tell me when the daily backup worked</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            One short message after each good backup. If a backup does not work, you always get an alert.
          </p>
        </div>
        <div>
          <div className="flex items-center gap-3">
            <Toggle
              checked={f.backupFile}
              onChange={(v) => setF({ ...f, backupFile: v })}
              label="Send me the backup file"
            />
            <span className="text-sm font-medium">Send me the backup file</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            The database file, locked with your backup password. Only one person gets it. Photos are not sent. A file
            over 50 MB is too big for Telegram.
          </p>
          {f.backupFile && info.backupLocked === false && (
            <Alert kind="warn" className="mt-2">
              The backup files have no password yet, so the file is not sent. Ask your IT person to set BACKUP_PASSWORD.
            </Alert>
          )}
        </div>
        <div>
          <div className="flex items-center gap-3">
            <Toggle
              checked={f.watchOnTelegram}
              onChange={(v) => setF({ ...f, watchOnTelegram: v })}
              label="Tell me about money given back, big discounts and locked accounts"
            />
            <span className="text-sm font-medium">
              Tell me about money given back, big discounts and locked accounts
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            You get a message at most 15 minutes after it happens. The same alerts are on the Watchdog page.
          </p>
        </div>
        {(f.backupMessage || f.backupFile || f.watchOnTelegram) && !info.telegramReady && (
          <Alert kind="warn">
            Telegram is not set up yet, so nothing can be sent. The super admin can do it in Settings &gt; Telegram.
          </Alert>
        )}
      </div>
      <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <Field
          label="Email of the accountant"
          hint="Gets the money and VAT report on the first day of each month, with Excel and PDF. No login is needed. Leave it empty for nobody."
        >
          <Input
            data-field="accountantEmail"
            type="email"
            value={f.accountantEmail}
            onChange={(e) => setF({ ...f, accountantEmail: e.target.value })}
            placeholder="name@company.com"
            autoComplete="off"
          />
        </Field>
        {f.accountantEmail.trim() && !info.emailReady && (
          <Alert kind="warn" className="mt-3">
            Emails are not set up yet, so nothing can be sent. The super admin can do it in Settings &gt; Email.
          </Alert>
        )}
      </div>
      <Field
        label="Forbidden items"
        hint="One per line. Workers see a warning if the item text matches. They are not blocked."
      >
        <Textarea
          data-field="forbiddenItems"
          rows={6}
          value={f.forbidden}
          onChange={(e) => setF({ ...f, forbidden: e.target.value })}
        />
      </Field>
      <div className="flex justify-end">
        <Button
          loading={busy}
          onClick={() =>
            // Only what was changed here. Before, a page that was open for a long time put back the other rules too.
            save(onlyChanged(toSave(f), toSave(start)))
          }
        >
          Save rules
        </Button>
      </div>
    </div>
  );
}
