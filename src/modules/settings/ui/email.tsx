"use client";
// Settings, tab Email: the account that sends reports and alerts to the team. Only the super admin sees this part.
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Eye, EyeOff } from "lucide-react";
import { api, errorText, fetcher } from "@/lib/client";
import { useApp } from "@/components/app-context";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Confirm,
  Empty,
  Field,
  Input,
  Select,
  Skeleton,
  Toggle,
  useToast,
  type BadgeColor,
} from "@/components/ui";
import { emailName } from "@/modules/email/kinds";
import { PROVIDERS, providerOf, type ProviderKey } from "@/modules/email/providers";
import type { ApiData } from "@/lib/api-types";
import type { GET as EmailGet } from "@/app/api/v1/settings/email/route";
import type { GET as LogGet } from "@/app/api/v1/settings/email/log/route";
import type { POST as TestPost } from "@/app/api/v1/settings/email/test/route";

type Data = ApiData<typeof EmailGet>;

export function EmailAccount({ onSaved }: { onSaved: () => void }) {
  const { data, mutate } = useSWR<Data>("/settings/email", fetcher);
  if (!data) return <Skeleton />;
  return (
    <div className="max-w-2xl space-y-4">
      <EmailForm
        // After "Remove" the boxes start again empty.
        key={String(data.saved)}
        d={data}
        onSaved={(now) => {
          onSaved();
          void mutate(now, { revalidate: false });
        }}
      />
      <TestCard d={data} />
      <SentList ready={data.ready} />
    </div>
  );
}

function EmailForm({ d, onSaved }: { d: Data; onSaved: (now: Data) => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    on: d.saved ? d.on : true,
    provider: d.provider,
    host: d.host,
    port: String(d.port),
    user: d.user,
    password: "", // the saved password is never sent to the browser: empty = keep it
    from: d.from,
    fromName: d.fromName,
    replyTo: d.replyTo,
  });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "remove">("");
  const [asking, setAsking] = useState(false);
  const p = providerOf(f.provider);
  // The saved password belongs to the saved account. For another account a new one is needed.
  const keeps =
    d.hasPassword &&
    d.provider === f.provider &&
    (p.login === "address" ? d.from === f.from.trim().toLowerCase() : d.user === f.user.trim()) &&
    (f.provider !== "other" || d.host === f.host.trim().toLowerCase());
  const run = async (what: "save" | "remove", words: string, job: () => Promise<Data>) => {
    setBusy(what);
    try {
      const now = await job();
      setF((x) => ({ ...x, password: "" }));
      setAsking(false);
      toast.ok(words);
      onSaved(now);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy("");
    }
  };
  const save = () =>
    run("save", "Saved.", () =>
      api<Data>("/settings/email", {
        method: "PUT",
        body: { ...f, port: f.port.trim() === "" ? null : Number(f.port) },
      }),
    );
  return (
    <div className="card space-y-4 p-5">
      <p className="text-sm text-slate-500">
        The system sends reports and alerts to the team by email. Here you choose the email account that sends them.
        Only the super admin can see this page.
      </p>
      {!d.canSave && (
        <Alert kind="warn">
          You cannot save yet. The server needs a secret called SETTINGS_KEY (16 letters or more). It locks the
          password, so nobody can read it from the database. With Docker, update and start the system again: it makes
          the key by itself. Without Docker, add SETTINGS_KEY to the .env file and start again.
        </Alert>
      )}
      {d.passwordUnreadable && (
        <Alert kind="danger">
          The saved password cannot be opened. SETTINGS_KEY in the .env file was changed or removed. Please type the
          password again and save.
        </Alert>
      )}
      {!d.saved && <Alert kind="warn">Email is not set up yet. No emails go out.</Alert>}
      {d.saved && !d.on && <Alert kind="warn">Emails are OFF. Nothing goes out, only tests.</Alert>}
      <div className="flex items-center gap-3">
        <Toggle checked={f.on} onChange={(on) => setF({ ...f, on })} label="Send emails" />
        <span className="text-sm font-medium">Send emails</span>
      </div>
      <Field label="Who sends your emails?">
        <Select
          data-field="provider"
          value={f.provider}
          onChange={(e) => {
            const next = providerOf(e.target.value);
            setF({ ...f, provider: next.key as ProviderKey, host: next.host, port: String(next.port), password: "" });
          }}
        >
          {PROVIDERS.map((x) => (
            <option key={x.key} value={x.key}>
              {x.label}
            </option>
          ))}
        </Select>
      </Field>
      <Alert>{p.help}</Alert>
      {f.provider === "other" && (
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label="Server (SMTP)">
            <Input
              data-field="host"
              value={f.host}
              onChange={(e) => setF({ ...f, host: e.target.value })}
              placeholder="smtp.company.com"
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <Field label="Port" hint="465 or 587">
            <Input
              data-field="port"
              type="number"
              value={f.port}
              onChange={(e) => setF({ ...f, port: e.target.value })}
            />
          </Field>
        </div>
      )}
      <Field label="Email address" hint="The emails come from this address.">
        <Input
          data-field="from"
          type="email"
          value={f.from}
          onChange={(e) => setF({ ...f, from: e.target.value })}
          placeholder={f.provider === "gmail" ? "name@gmail.com" : "reports@yourcompany.com"}
          autoComplete="off"
        />
      </Field>
      {p.login === "own" && (
        <Field label="Login">
          <Input
            data-field="user"
            value={f.user}
            onChange={(e) => setF({ ...f, user: e.target.value })}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      )}
      <Field
        label={p.secret}
        hint={
          keeps
            ? "It is saved, and never shown again. Leave this empty to keep it, or type a new one."
            : "Secret. It is locked (encrypted) when saved."
        }
      >
        <div className="flex gap-2">
          <Input
            data-field="password"
            type={show ? "text" : "password"}
            value={f.password}
            onChange={(e) => setF({ ...f, password: e.target.value })}
            autoComplete="new-password"
            spellCheck={false}
            placeholder={keeps ? "Saved (hidden)" : ""}
          />
          <Button
            variant="secondary"
            type="button"
            aria-label={show ? "Hide the password" : "Show the password"}
            icon={show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            onClick={() => setShow(!show)}
          />
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Sender name" hint="People see this name. Empty = your company name.">
          <Input
            data-field="fromName"
            value={f.fromName}
            onChange={(e) => setF({ ...f, fromName: e.target.value })}
            autoComplete="off"
          />
        </Field>
        <Field label="Answers go to" hint="When someone presses Reply. Empty = the address above.">
          <Input
            data-field="replyTo"
            type="email"
            value={f.replyTo}
            onChange={(e) => setF({ ...f, replyTo: e.target.value })}
            autoComplete="off"
          />
        </Field>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {d.saved && (
          <Button variant="secondary" onClick={() => setAsking(true)}>
            Remove email account
          </Button>
        )}
        <Button loading={busy === "save"} onClick={save}>
          Save email account
        </Button>
      </div>
      <Confirm
        open={asking}
        danger
        title="Remove the email account?"
        text="The address and the password saved here are deleted. No more reports and alerts go out by email."
        yes="Yes, remove"
        loading={busy === "remove"}
        onNo={() => setAsking(false)}
        onYes={() => run("remove", "Removed.", () => api<Data>("/settings/email", { method: "DELETE" }))}
      />
    </div>
  );
}

function TestCard({ d }: { d: Data }) {
  const { mutate } = useSWRConfig();
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const test = async () => {
    setBusy(true);
    setRes(null);
    try {
      const r = await api<ApiData<typeof TestPost>>("/settings/email/test", { body: { to } });
      setRes(
        r.ok
          ? { ok: true, text: "Sent. Look in the inbox, and also in the spam folder." }
          : { ok: false, text: r.error },
      );
    } catch (e) {
      setRes({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
      // The test is in the list below too.
      void mutate((key) => typeof key === "string" && key.startsWith("/settings/email/log"));
    }
  };
  return (
    <div data-now className="card space-y-3 p-5">
      <h2 className="font-medium">Test it</h2>
      <p className="text-sm text-slate-500">Save first. Then type your own email address and press the button.</p>
      <div className="flex flex-wrap gap-2">
        <Input
          data-field="to"
          type="email"
          aria-label="Email address for the test"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="name@company.com"
          className="min-w-0 flex-1 basis-56"
        />
        <Button variant="secondary" loading={busy} disabled={!d.hasPassword || !to.trim()} onClick={test}>
          Send a test
        </Button>
      </div>
      <div role="status">{res && <Alert kind={res.ok ? "ok" : "danger"}>{res.text}</Alert>}</div>
    </div>
  );
}

const STATUS: Record<string, { label: string; color: BadgeColor }> = {
  WAITING: { label: "Waiting", color: "amber" },
  SENDING: { label: "Sending", color: "blue" },
  SENT: { label: "Sent", color: "green" },
  FAILED: { label: "Failed", color: "red" },
};

function SentList({ ready }: { ready: boolean }) {
  const { when } = useApp();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const { data, mutate } = useSWR<ApiData<typeof LogGet>>(
    `/settings/email/log?page=${page}${failed ? "&failed=1" : ""}`,
    fetcher,
    { refreshInterval: 15_000, keepPreviousData: true },
  );
  const again = async (id: string) => {
    setBusy(id);
    try {
      await api(`/settings/email/log/${id}`, { method: "POST" });
      toast.ok("We try to send it again now.");
      await mutate();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy("");
    }
  };
  return (
    <div data-now className="card space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">Sent emails (last 60 days)</h2>
        <Checkbox
          checked={failed}
          onChange={(v) => {
            setFailed(v);
            setPage(1);
          }}
          label={`Only failed${data?.failed ? ` (${data.failed})` : ""}`}
        />
      </div>
      {!data ? (
        <Skeleton rows={3} />
      ) : !data.emails.length ? (
        <Empty title={failed ? "No failed emails" : "No emails yet"} />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.emails.map((m) => (
            <li key={m.id} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <div className="break-words font-medium">{m.subject}</div>
                <div className="break-words text-xs text-slate-500">
                  {emailName(m.kind)} · {m.to} · {when(m.sentAt ?? m.createdAt)}
                </div>
                {m.error && <div className="mt-1 break-words text-xs text-red-600 dark:text-red-400">{m.error}</div>}
                {m.error && m.status === "WAITING" && (
                  <div className="text-xs text-slate-500">We try again by ourselves.</div>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <Badge color={STATUS[m.status]?.color}>{STATUS[m.status]?.label ?? m.status}</Badge>
                {m.status === "FAILED" && m.kind !== "TEST" && ready && (
                  <Button size="sm" variant="secondary" loading={busy === m.id} onClick={() => again(m.id)}>
                    Send again
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && data.pages > 1 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          <span className="text-slate-500">
            Page {page} of {data.pages}
          </span>
          <Button size="sm" variant="secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
            Older
          </Button>
        </div>
      )}
    </div>
  );
}
