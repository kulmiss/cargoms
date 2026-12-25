"use client";
import { useAddress } from "@/lib/address";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Eye, EyeOff, Plus, Trash2, Upload, X } from "lucide-react";
import { api, fetcher, upload, errorText } from "@/lib/client";
import {
  Alert,
  Badge,
  Button,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
  Textarea,
  Toggle,
  useToast,
  Checkbox,
} from "@/components/ui";
import { DataTable } from "@/components/data-table";
import { useApp } from "@/components/app-context";
import { LOGIN_LIMITS_RANGE as R } from "@/lib/login-guard";
import { companyName, FALLBACK_COMPANY_NAME } from "@/lib/company";
import {
  LOYALTY_COLORS,
  LOYALTY_COLOR_KEYS,
  LOYALTY_LIMITS as LL,
  loyaltyProblem,
  ordinal,
  sortLevels,
  type LoyaltyColor,
  type LoyaltySettings,
} from "@/lib/loyalty";
import { messageNote } from "@/lib/message-note";
import { DECORATIONS, decorationNow, decorationToday } from "@/lib/decorations";
import { BarDecoration } from "@/components/decoration";
import { LoyaltyBadge } from "@/components/loyalty-badge";
import { useLeaveGuard } from "@/components/leave-guard";
import type { ApiData } from "@/lib/api-types";
import type { GET as CountriesGet } from "@/app/api/v1/countries/route";
import type { GET as PaymentTypesGet } from "@/app/api/v1/payment-types/route";
import type { GET as SettingsGet } from "@/app/api/v1/settings/route";
import type { GET as SettingsTwilioGet } from "@/app/api/v1/settings/twilio/route";
import type { POST as MessagesTestPost } from "@/app/api/v1/messages/test/route";

type Settings = ApiData<typeof SettingsGet>;

type Tab = "branding" | "rules" | "loyalty" | "messages" | "payments" | "login" | "decorations" | "twilio";

export default function SettingsPage() {
  const { data, mutate } = useSWR<ApiData<typeof SettingsGet>>("/settings", fetcher);
  const { user } = useApp();
  const [tab, setTab] = useAddress<Tab>("tab", "branding", [
    "branding",
    "rules",
    "loyalty",
    "messages",
    "payments",
    "login",
    ...(user.isSuperAdmin ? (["decorations", "twilio"] as const) : []),
  ]);
  const guard = useLeaveGuard("Your changes are not saved.");
  const onSaved = () => {
    guard.saved();
    void mutate();
  };
  return (
    <div>
      {guard.dialog}
      <PageHeader title="Settings" sub="Company look, rules and message texts." />
      <Tabs
        tabs={[
          { key: "branding", label: "Branding" },
          { key: "rules", label: "Rules" },
          { key: "loyalty", label: "Loyalty" },
          { key: "messages", label: "Message texts" },
          { key: "payments", label: "Payment types" },
          { key: "login", label: "Login safety" },
          ...(user.isSuperAdmin
            ? [
                { key: "decorations" as Tab, label: "Decorations" },
                { key: "twilio" as Tab, label: "Messages (Twilio)" },
              ]
            : []),
        ]}
        value={tab}
        onChange={(t) => guard.check(() => setTab(t))}
      />
      {!data ? (
        <Skeleton />
      ) : (
        <div {...guard.watch}>
          {tab === "branding" && <Branding s={data.settings} onSaved={onSaved} />}
          {tab === "rules" && <Rules s={data.settings} info={data} onSaved={onSaved} />}
          {tab === "loyalty" && <Loyalty s={data.settings} onSaved={onSaved} />}
          {tab === "messages" && <Texts s={data.settings} defaults={data.defaults} onSaved={onSaved} />}
          {tab === "payments" && (
            <div data-now>
              <PaymentTypes />
            </div>
          )}
          {tab === "login" && <LoginSafety s={data.settings} onSaved={onSaved} />}
          {tab === "decorations" && user.isSuperAdmin && <Decorations s={data.settings} onSaved={onSaved} />}
          {tab === "twilio" && user.isSuperAdmin && <TwilioKeys onSaved={guard.saved} />}
        </div>
      )}
    </div>
  );
}

function useSave(onSaved: () => void) {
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

function ImagePick({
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
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
          <Upload className="h-4 w-4" /> {busy ? "Uploading..." : "Upload"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              try {
                onChange(await upload(f, "branding"));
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

function Branding({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
  const [b, setB] = useState(s.branding);
  const { busy, save } = useSave(onSaved);
  return (
    <div className="card max-w-2xl space-y-4 p-5">
      <Field label="Company name">
        <Input
          data-field="name"
          value={b.name}
          onChange={(e) => setB({ ...b, name: e.target.value })}
          maxLength={40}
          placeholder={FALLBACK_COMPANY_NAME}
          required
        />
      </Field>
      <Field label="Slogan">
        <Input
          data-field="slogan"
          value={b.slogan}
          onChange={(e) => setB({ ...b, slogan: e.target.value })}
          maxLength={80}
        />
      </Field>
      <Field label="Brand color" hint="Used for buttons and the menu.">
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={b.brandColor}
            onChange={(e) => setB({ ...b, brandColor: e.target.value })}
            className="h-10 w-14 cursor-pointer rounded border border-slate-300 bg-transparent"
          />
          <Input
            data-field="brandColor"
            value={b.brandColor}
            onChange={(e) => setB({ ...b, brandColor: e.target.value })}
            className="w-32"
          />
          {["#2563eb", "#0f766e", "#7c3aed", "#dc2626", "#ea580c"].map((c) => (
            <button
              key={c}
              data-change
              onClick={() => setB({ ...b, brandColor: c })}
              className="h-7 w-7 rounded-full border-2 border-white shadow"
              style={{ background: c }}
              aria-label={c}
            />
          ))}
        </div>
      </Field>
      <ImagePick
        label="Logo"
        value={b.logoUrl}
        onChange={(v) => setB({ ...b, logoUrl: v })}
        hint="A square picture works best."
      />
      <ImagePick
        label="Login page picture"
        value={b.loginImageUrl}
        onChange={(v) => setB({ ...b, loginImageUrl: v })}
        hint="A big picture shown next to the login form on computers."
      />
      <div className="flex justify-end">
        <Button loading={busy} onClick={() => save({ branding: b }, true)}>
          Save branding
        </Button>
      </div>
    </div>
  );
}

// An empty box is sent as "nothing" (null), so the server asks for a number. Before, Number("") made it 0:
// an empty "Auto logout" box quietly turned auto logout off.
const numberOrEmpty = (v: number | string) => (String(v).trim() === "" ? null : Number(v));

function Rules({ s, info, onSaved }: { s: Settings["settings"]; info: Settings; onSaved: () => void }) {
  // The number fields hold text while the person types.
  const [f, setF] = useState<{
    maxWeightKg: number | string;
    notPickedUpDays: number | string;
    reminderDays: number | string;
    summaryOn: boolean;
    summaryHour: number;
    backupMessage: boolean;
    backupFile: boolean;
    watchOnTelegram: boolean;
    idleLogoutMinutes: number | string;
    calendar: string;
    lateFactor: number | string;
    forbidden: string;
  }>({
    maxWeightKg: s.maxWeightKg,
    notPickedUpDays: s.notPickedUpDays,
    reminderDays: s.reminderDays,
    summaryOn: s.dailySummary.on,
    summaryHour: s.dailySummary.hour,
    backupMessage: s.backupOnTelegram.message,
    backupFile: s.backupOnTelegram.file,
    watchOnTelegram: s.watchOnTelegram,
    idleLogoutMinutes: s.idleLogoutMinutes,
    calendar: s.calendar,
    lateFactor: s.lateFactor,
    forbidden: s.forbiddenItems.join("\n"),
  });
  const { busy, save } = useSave(onSaved);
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
            Telegram is not set up yet, so nothing can be sent. Ask your IT person to set it up first.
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
            Telegram is not set up yet, so nothing can be sent. Ask your IT person to set it up first.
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
            save({
              maxWeightKg: numberOrEmpty(f.maxWeightKg),
              notPickedUpDays: numberOrEmpty(f.notPickedUpDays),
              reminderDays: numberOrEmpty(f.reminderDays),
              dailySummary: { on: f.summaryOn, hour: f.summaryHour },
              backupOnTelegram: { message: f.backupMessage, file: f.backupFile },
              watchOnTelegram: f.watchOnTelegram,
              idleLogoutMinutes: numberOrEmpty(f.idleLogoutMinutes),
              calendar: f.calendar,
              lateFactor: numberOrEmpty(f.lateFactor),
              forbiddenItems: f.forbidden
                .split("\n")
                .map((x: string) => x.trim())
                .filter(Boolean),
            })
          }
        >
          Save rules
        </Button>
      </div>
    </div>
  );
}

// Loyalty rewards: every Xth shipment of a customer gets a discount. The level (by the number of shipments) decides the %.
type LevelRow = { key: number; name: string; from: string; percent: string; color: LoyaltyColor };
function Loyalty({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
  const l: LoyaltySettings = s.loyalty;
  const [on, setOn] = useState(l.on);
  const [every, setEvery] = useState(String(l.every));
  const [rows, setRows] = useState<LevelRow[]>(() =>
    sortLevels(l.levels).map((x, i) => ({
      key: i,
      name: x.name,
      from: String(x.from),
      percent: String(x.percent),
      color: x.color,
    })),
  );
  const [next, setNext] = useState(l.levels.length + 1);
  const { busy, save } = useSave(onSaved);
  const value: LoyaltySettings = {
    on,
    every: Number(every),
    levels: rows.map((r) => ({
      name: r.name.trim(),
      from: Number(r.from),
      percent: Number(r.percent),
      color: r.color,
    })),
  };
  const problem =
    every === "" || rows.some((r) => r.from === "" || r.percent === "")
      ? "Please fill in every number."
      : loyaltyProblem(value);
  const set = (key: number, patch: Partial<LevelRow>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const sorted = sortLevels(value.levels);
  const n = Number(every) || 10;
  return (
    <div className="card max-w-3xl space-y-4 p-5">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
        <div>
          <div className="font-medium">Loyalty rewards</div>
          <div className="text-sm text-slate-500">
            Customers who send many shipments get a discount. Only the sender counts. When this is off, shipments are
            not counted and no discount is given.
          </div>
        </div>
        <Toggle checked={on} onChange={setOn} label="Loyalty rewards" />
      </div>
      <Field
        label="Every how many shipments?"
        hint={`${LL.minEvery} to ${LL.maxEvery}. Example: ${n} = the ${ordinal(n)}, ${ordinal(n * 2)}, ${ordinal(n * 3)}... shipment of a customer gets the discount.`}
      >
        <Input
          data-field="every"
          type="number"
          min={LL.minEvery}
          max={LL.maxEvery}
          className="w-32"
          value={every}
          onChange={(e) => setEvery(e.target.value)}
        />
      </Field>
      <div>
        <div className="font-medium">Levels</div>
        <p className="text-sm text-slate-500">
          A customer moves up a level when they have sent more shipments. Each level has its own discount (1% to{" "}
          {LL.maxPercent}%) and badge color. Up to {LL.maxLevels} levels.
        </p>
        <div className="mt-3 space-y-2">
          {rows.map((r, i) => (
            <div
              key={r.key}
              className="grid grid-cols-2 items-end gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-[1fr_120px_100px_140px_auto] dark:border-slate-700"
            >
              <Field label="Level name">
                <Input
                  data-field="name"
                  value={r.name}
                  maxLength={20}
                  onChange={(e) => set(r.key, { name: e.target.value })}
                  aria-label={`Level ${i + 1}: name`}
                />
              </Field>
              <Field label="From shipment">
                <Input
                  data-field="from"
                  type="number"
                  min={1}
                  value={r.from}
                  onChange={(e) => set(r.key, { from: e.target.value })}
                  aria-label={`Level ${i + 1}: from shipment`}
                />
              </Field>
              <Field label="Discount %">
                <Input
                  data-field="percent"
                  type="number"
                  min={1}
                  max={LL.maxPercent}
                  value={r.percent}
                  onChange={(e) => set(r.key, { percent: e.target.value })}
                  aria-label={`Level ${i + 1}: discount %`}
                />
              </Field>
              <Field label="Badge color">
                <Select
                  data-field="color"
                  value={r.color}
                  onChange={(e) => set(r.key, { color: e.target.value as LoyaltyColor })}
                  aria-label={`Level ${i + 1}: badge color`}
                >
                  {LOYALTY_COLOR_KEYS.map((c) => (
                    <option key={c} value={c}>
                      {LOYALTY_COLORS[c].label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex items-center gap-2 pb-1.5">
                <LoyaltyBadge count={Number(r.from) || 1} color={r.color} level={r.name} />
                <Button
                  data-change
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove level ${r.name || i + 1}`}
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}
                />
              </div>
            </div>
          ))}
          {rows.length === 0 && <p className="text-sm text-slate-500">No levels yet.</p>}
        </div>
        {rows.length < LL.maxLevels && (
          <Button
            data-change
            variant="secondary"
            size="sm"
            className="mt-2"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => {
              const last = sorted[sorted.length - 1];
              setRows((all) => [
                ...all,
                {
                  key: next + 1000,
                  name: "",
                  from: String(last ? last.from + 50 : 1),
                  percent: String(Math.min(LL.maxPercent, last ? last.percent + 5 : 10)),
                  color: "blue",
                },
              ]);
              setNext(next + 1);
            }}
          >
            Add level
          </Button>
        )}
      </div>
      {!problem && sorted.length > 0 && (
        <Alert>
          <div className="font-medium">How it works now:</div>
          {sorted.map((x, i) => {
            const to = sorted[i + 1] ? `${sorted[i + 1].from - 1}` : null;
            return (
              <div key={x.name}>
                {x.name}: shipments {x.from}
                {to ? ` to ${to}` : " and more"}. Every {ordinal(n)} shipment gets {x.percent}% off.
              </div>
            );
          })}
          {sorted[0].from > 1 && <div>Shipments 1 to {sorted[0].from - 1}: no discount.</div>}
          <div className="mt-1 text-xs">
            If a worker removes a discount, the next shipment gets it. Cancelled shipments do not count.
          </div>
        </Alert>
      )}
      {problem && <Alert kind="warn">{problem}</Alert>}
      <div className="flex justify-end">
        <Button loading={busy} disabled={!!problem} onClick={() => save({ loyalty: value })}>
          Save loyalty
        </Button>
      </div>
    </div>
  );
}

const TEXT_LABELS: Record<string, string> = {
  savedSender: "1. Saved — to the sender",
  savedReceiver: "1. Saved — to the receiver (no sender name)",
  ready: "2. Ready to pick up — to the receiver",
  pickedUp: "3. Picked up — to the sender",
  returned: "Item goes back — to the sender",
  reminder: "Pick up reminder — to the receiver (only if reminders are on)",
  resetCode: "Password reset code — to the worker",
};

function Texts({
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
              <Button data-change variant="ghost" size="sm" onClick={() => setT({ ...t, [k]: defaultTexts[k] })}>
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

function PaymentTypes() {
  const { data, mutate } = useSWR<ApiData<typeof PaymentTypesGet>>("/payment-types", fetcher);
  const { data: c } = useSWR<ApiData<typeof CountriesGet>>("/countries", fetcher);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", kind: "MOBILE", countryId: "", needsPhoto: true });
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const patch = async (id: string, body: { needsPhoto?: boolean; active?: boolean }) => {
    try {
      await api(`/payment-types/${id}`, { method: "PATCH", body });
      mutate();
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <>
      <p className="mb-3 text-sm text-slate-500">
        Ways customers can pay. Mobile money and bank need a photo of the proof.
      </p>
      <DataTable
        id="payment-types"
        rows={data?.types}
        search={{ placeholder: "Search payment types" }}
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Add
          </Button>
        }
        columns={[
          {
            key: "name",
            label: "Name",
            mobile: "title",
            canHide: false,
            sort: (t) => t.name,
            text: (t) => `${t.name} ${t.country?.name ?? ""}`,
            render: (t) => t.name,
          },
          {
            key: "kind",
            label: "Type",
            sort: (t) => t.kind,
            render: (t) => (
              <Badge color={t.kind === "CASH" ? "green" : t.kind === "MOBILE" ? "blue" : "purple"}>
                {t.kind === "CASH" ? "Cash" : t.kind === "MOBILE" ? "Mobile money" : "Bank transfer"}
              </Badge>
            ),
          },
          { key: "country", label: "Country", render: (t) => t.country?.name ?? "All countries" },
          {
            key: "photo",
            label: "Needs photo",
            render: (t) => (
              <Toggle
                checked={t.needsPhoto}
                label={`${t.name}: needs photo`}
                onChange={(v) => patch(t.id, { needsPhoto: v })}
              />
            ),
          },
          {
            key: "on",
            label: "In use",
            render: (t) => (
              <Toggle checked={t.active} label={`${t.name}: in use`} onChange={(v) => patch(t.id, { active: v })} />
            ),
          },
        ]}
      />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add payment type"
        cancel
        footer={
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await api("/payment-types", { body: { ...f, countryId: f.countryId || null } });
                setOpen(false);
                setF({ name: "", kind: "MOBILE", countryId: "", needsPhoto: true });
                mutate();
                toast.ok("Saved.");
              } catch (e) {
                toast.error(errorText(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Save
          </Button>
        }
      >
        <div className="space-y-3">
          <Field label="Name">
            <Input
              data-field="name"
              value={f.name}
              onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder="telebirr"
              autoFocus
            />
          </Field>
          <Field label="Type">
            <Select
              data-field="kind"
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value, needsPhoto: e.target.value !== "CASH" })}
            >
              <option value="MOBILE">Mobile money</option>
              <option value="BANK">Bank transfer</option>
              <option value="CASH">Cash</option>
            </Select>
          </Field>
          <Field label="Country">
            <Select
              data-field="countryId"
              value={f.countryId}
              onChange={(e) => setF({ ...f, countryId: e.target.value })}
            >
              <option value="">All countries</option>
              {c?.countries?.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
          <Checkbox
            label="Worker must take a photo of the payment proof"
            checked={f.needsPhoto}
            onChange={(v) => setF({ ...f, needsPhoto: v })}
          />
        </div>
      </Modal>
    </>
  );
}

// Login safety: how many wrong passwords lock an account, and for how long. Only the super admin can change it.
function LoginSafety({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
  const { user } = useApp();
  const [f, setF] = useState({
    wrongPasswords: String(s.loginLimits.wrongPasswords),
    lockMinutes: String(s.loginLimits.lockMinutes),
  });
  const { busy, save } = useSave(onSaved);
  const can = user.isSuperAdmin;
  return (
    <div className="card max-w-2xl space-y-4 p-5">
      {!can && <Alert>Only the super admin can change these numbers.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Wrong passwords before the account is locked"
          hint={`From ${R.wrongPasswords.min} to ${R.wrongPasswords.max}. Wrong codes from the authenticator app count too.`}
        >
          <Input
            data-field="wrongPasswords"
            type="number"
            min={R.wrongPasswords.min}
            max={R.wrongPasswords.max}
            disabled={!can}
            value={f.wrongPasswords}
            onChange={(e) => setF({ ...f, wrongPasswords: e.target.value })}
          />
        </Field>
        <Field
          label="Wait time when locked (minutes)"
          hint={`From ${R.lockMinutes.min} to ${R.lockMinutes.max} (1 day). 60 = 1 hour. Then the account opens by itself. A manager can unlock it at once.`}
        >
          <Input
            data-field="lockMinutes"
            type="number"
            min={R.lockMinutes.min}
            max={R.lockMinutes.max}
            disabled={!can}
            value={f.lockMinutes}
            onChange={(e) => setF({ ...f, lockMinutes: e.target.value })}
          />
        </Field>
      </div>
      <p className="text-sm text-slate-500">
        A whole branch is never locked. Only the worker who typed the wrong password waits.
      </p>
      {can && (
        <div className="flex justify-end">
          <Button
            loading={busy}
            onClick={() =>
              save({ loginLimits: { wrongPasswords: Number(f.wrongPasswords), lockMinutes: Number(f.lockMinutes) } })
            }
          >
            Save login safety
          </Button>
        </div>
      )}
    </div>
  );
}

// Holiday decorations: one event at a time. Only the super admin sees this part.
function Decorations({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
  const router = useRouter();
  const { dayText } = useApp();
  const [f, setF] = useState(s.decoration);
  const { busy, save } = useSave(() => {
    onSaved();
    router.refresh(); // show it (or take it away) in the top bar at once
  });
  const showing = decorationNow(s.decoration);
  const over = s.decoration.on && !showing;
  return (
    <div className="card max-w-2xl space-y-5 p-5">
      <Alert kind={showing ? "ok" : "info"}>
        {showing
          ? `Now ON: ${showing.name}. ${
              s.decoration.until
                ? `The last day is ${dayText(s.decoration.until)}. Then it turns off by itself.`
                : "It stays on until you turn it off."
            }`
          : over
            ? `Now OFF. The last day was ${dayText(s.decoration.until)}.`
            : "Now OFF. The system has its normal look."}
      </Alert>
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-sm font-medium">Show the decoration</div>
          <p className="text-sm text-slate-500">All staff and customers see it. Receipts and stickers do not change.</p>
        </div>
        <Toggle label="Show the decoration" checked={f.on} onChange={(on) => setF({ ...f, on })} />
      </div>
      <fieldset>
        <legend className="label">Event</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {DECORATIONS.map((d) => (
            <label
              key={d.key}
              className="cursor-pointer overflow-hidden rounded-lg border border-slate-200 has-checked:border-brand has-checked:ring-2 has-checked:ring-brand/20 has-focus-visible:ring-2 has-focus-visible:ring-brand dark:border-slate-700"
            >
              <span className="flex h-14 justify-center overflow-hidden bg-[#111827]">
                <BarDecoration event={d.key} className="shrink-0" />
              </span>
              <span className="flex items-center gap-2 px-3 py-2 text-sm">
                <input
                  type="radio"
                  name="event"
                  checked={f.event === d.key}
                  onChange={() => setF({ ...f, event: d.key })}
                />
                <span>
                  <span className="block font-medium">{d.name}</span>
                  <span className="block text-xs text-slate-500">{d.greeting}</span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label="Last day (you can leave it empty)"
        hint="After this day it turns off by itself. Empty = it stays on until you turn it off."
      >
        <Input
          data-field="until"
          type="date"
          min={decorationToday()}
          value={f.until}
          onChange={(e) => setF({ ...f, until: e.target.value })}
          className="sm:w-52"
        />
      </Field>
      <div className="flex justify-end">
        <Button loading={busy} onClick={() => save({ decoration: f })}>
          Save decorations
        </Button>
      </div>
    </div>
  );
}

// Messages (Twilio): the keys that send WhatsApp and SMS. Only the super admin sees this part.
const TEMPLATE_LABELS: Record<string, string> = {
  SAVED_SENDER: "Item saved (to the sender)",
  SAVED_RECEIVER: "Item saved (to the receiver)",
  READY: "Item is ready",
  PICKED_UP: "Item picked up",
};

function TwilioKeys({ onSaved }: { onSaved: () => void }) {
  const { data, mutate } = useSWR<ApiData<typeof SettingsTwilioGet>>("/settings/twilio", fetcher);
  if (!data) return <Skeleton />;
  return (
    <TwilioForm
      d={data}
      onSaved={() => {
        onSaved();
        void mutate();
      }}
    />
  );
}

function TwilioForm({ d, onSaved }: { d: ApiData<typeof SettingsTwilioGet>; onSaved: () => void }) {
  const toast = useToast();
  const templates: Record<string, string> = { ...d.templates };
  const [f, setF] = useState({
    on: d.on,
    accountSid: d.accountSid,
    authToken: "", // the saved token is never sent to the browser: empty = keep it
    smsFrom: d.smsFrom,
    whatsappFrom: d.whatsappFrom,
    templates,
  });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [to, setTo] = useState("");
  const [testing, setTesting] = useState(false);
  const [res, setRes] = useState<ApiData<typeof MessagesTestPost> | { ok: false; error: string } | null>(null);
  const save = async () => {
    setBusy(true);
    try {
      await api("/settings/twilio", { method: "PUT", body: f });
      setF((x) => ({ ...x, authToken: "" })); // the token is saved: do not keep it on the screen
      toast.ok("Saved.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setTesting(true);
    setRes(null);
    try {
      setRes(await api<ApiData<typeof MessagesTestPost>>("/messages/test", { body: { to } }));
    } catch (e) {
      setRes({ ok: false, error: errorText(e) });
    } finally {
      setTesting(false);
    }
  };
  return (
    <div className="max-w-2xl space-y-4">
      <div className="card space-y-4 p-5">
        <p className="text-sm text-slate-500">
          Twilio is the service that sends WhatsApp and SMS to customers. Copy these keys from your Twilio account
          (twilio.com, Console). Only the super admin can see this page.
        </p>
        {!d.canSave && (
          <Alert kind="warn">
            You cannot save keys yet. The server needs a secret called SETTINGS_KEY (16 letters or more). It locks the
            token, so nobody can read it from the database. With Docker, update and start the system again: it makes the
            key by itself. Without Docker, add SETTINGS_KEY to the .env file and start again.
          </Alert>
        )}
        {d.tokenUnreadable && (
          <Alert kind="danger">
            The saved token cannot be opened. SETTINGS_KEY in the .env file was changed or removed. Please type the Auth
            Token again and save.
          </Alert>
        )}
        {d.source === "env" && (
          <Alert>Now the keys come from the .env file. When you save keys here, these are used instead.</Alert>
        )}
        {d.source === "none" && (
          <Alert kind="warn">No Twilio keys yet. No messages are sent. The system still works.</Alert>
        )}
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <div>
            <div className="font-medium">Send messages</div>
            <div className="text-sm text-slate-500">Turn off to stop all WhatsApp and SMS. The keys stay saved.</div>
          </div>
          <Toggle checked={f.on} onChange={(v) => setF({ ...f, on: v })} label="Send messages" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Account SID" hint="Starts with AC.">
            <Input
              data-field="accountSid"
              value={f.accountSid}
              onChange={(e) => setF({ ...f, accountSid: e.target.value })}
              placeholder="AC..."
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <Field
            label="Auth Token"
            hint={
              d.hasToken
                ? "A token is saved. It is never shown again. Leave this empty to keep it, or type a new one."
                : "Secret. It is locked (encrypted) when saved."
            }
          >
            <div className="flex gap-2">
              <Input
                data-field="authToken"
                type={show ? "text" : "password"}
                value={f.authToken}
                onChange={(e) => setF({ ...f, authToken: e.target.value })}
                autoComplete="new-password"
                spellCheck={false}
                placeholder={d.hasToken ? "Saved (hidden)" : ""}
              />
              <Button
                variant="secondary"
                type="button"
                aria-label={show ? "Hide the token" : "Show the token"}
                icon={show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                onClick={() => setShow(!show)}
              />
            </div>
          </Field>
          <Field
            label="SMS from"
            hint="Your Twilio phone, like +15005550006. Or a Messaging Service SID (starts with MG)."
          >
            <Input
              data-field="smsFrom"
              value={f.smsFrom}
              onChange={(e) => setF({ ...f, smsFrom: e.target.value })}
              placeholder="+1..."
            />
          </Field>
          <Field label="WhatsApp from" hint="Your WhatsApp number in Twilio, like +14155238886.">
            <Input
              data-field="whatsappFrom"
              value={f.whatsappFrom}
              onChange={(e) => setF({ ...f, whatsappFrom: e.target.value })}
              placeholder="+1..."
            />
          </Field>
        </div>
        <div>
          <div className="font-medium">WhatsApp templates (you can leave these empty)</div>
          <p className="text-sm text-slate-500">
            WhatsApp needs an approved template to start a chat. Make them in Twilio (Content Template Builder) and copy
            the ID (starts with HX). Empty = we send plain text.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {Object.keys(TEMPLATE_LABELS).map((k) => (
              <Field key={k} label={TEMPLATE_LABELS[k]}>
                <Input
                  value={f.templates[k] ?? ""}
                  onChange={(e) => setF({ ...f, templates: { ...f.templates, [k]: e.target.value } })}
                  placeholder="HX..."
                />
              </Field>
            ))}
          </div>
        </div>
        <p className="text-sm text-slate-500">To use the .env file again, empty the Account SID and save.</p>
        <div className="flex justify-end">
          <Button loading={busy} onClick={save}>
            Save Twilio keys
          </Button>
        </div>
      </div>
      <div data-now className="card space-y-3 p-5">
        <div className="font-medium">Send a test message</div>
        <p className="text-sm text-slate-500">
          Save first. Then type your phone and press Send. WhatsApp is tried first, then SMS.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Phone with country code" className="min-w-[14rem] flex-1">
            <Input
              data-field="to"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="+251911223344"
              inputMode="tel"
            />
          </Field>
          <Button variant="secondary" loading={testing} disabled={to.trim().length < 8} onClick={test}>
            Send test
          </Button>
        </div>
        {res &&
          (res.ok ? (
            <Alert kind="ok">Sent by {res.channel === "WHATSAPP" ? "WhatsApp" : "SMS"}. Check the phone.</Alert>
          ) : (
            <Alert kind="danger">Not sent. {messageNote(res.error) || "We do not know why."}</Alert>
          ))}
      </div>
    </div>
  );
}
