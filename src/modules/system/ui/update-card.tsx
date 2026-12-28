"use client";
import { useState } from "react";
import { CheckCircle2, Download, RefreshCw } from "lucide-react";
import type { GET } from "@/app/api/v1/system/route";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, Field, Input, Modal, Spinner, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import { api, errorText } from "@/lib/client";
import { many } from "@/lib/plural";

export type SystemData = Extract<ApiData<typeof GET>, { demo: false }>;

const RESULT: Record<string, { label: string; color: "green" | "amber" | "red" }> = {
  done: { label: "Updated", color: "green" },
  failed: { label: "Not updated", color: "amber" },
  stuck: { label: "Needs help", color: "red" },
};

export function UpdateCard({ data, reload }: { data: SystemData["update"]; reload: () => void }) {
  const { date } = useApp();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [pressed, setPressed] = useState(false);
  const isNew = !!data.newest && data.newest !== data.current;
  const w = data.work;
  const working = w.state === "working";

  const look = async () => {
    setPressed(true);
    try {
      await api("/system/check", { method: "POST" });
      reload();
    } catch (e) {
      toast.error(errorText(e));
    }
    setPressed(false);
  };

  return (
    <section className="card p-4" aria-labelledby="update-title">
      <h2 id="update-title" className="flex items-center gap-2 font-semibold">
        <RefreshCw className="h-4 w-4" /> Update the system
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        One press gets the new version: the code and the database. Your data stays. If something goes wrong, the old
        version comes back by itself.
      </p>

      {data.currentDate && (
        <p className="mt-3 text-sm">
          Your version: <b>{date(data.currentDate, true)}</b>{" "}
          <span className="font-mono text-xs text-slate-500">{data.current?.slice(0, 7)}</span>
        </p>
      )}

      <div className="mt-3 space-y-3" role="status">
        {working && (
          <div className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <Spinner className="mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-medium">{w.message}</p>
              {w.startedAt && <p className="text-slate-500">Started: {date(w.startedAt, true)}</p>}
            </div>
          </div>
        )}
        {w.state === "failed" && <Alert kind="warn">{w.message}</Alert>}
        {w.state === "stuck" && <Alert kind="danger">{w.message}</Alert>}
        {w.state === "done" && !isNew && <Alert kind="ok">{w.message}</Alert>}
      </div>

      {!data.helper && !working ? (
        <HelperMissing />
      ) : (
        !working && (
          <>
            {isNew ? (
              <div className="mt-3 rounded-lg border border-brand/40 p-3">
                <p className="font-medium">
                  New version ready <Badge color="blue">{many(data.news.length || 1, "change")}</Badge>
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
                  {data.news.map((n) => (
                    <li key={n.id} className="break-words">
                      {n.text}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              data.checkedAt &&
              !data.problem && (
                <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> You have the newest version.
                </p>
              )
            )}
            {data.problem && <p className="mt-3 text-sm text-red-600">{data.problem}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {isNew && w.state !== "stuck" && (
                <Button icon={<Download className="h-4 w-4" />} onClick={() => setAsking(true)}>
                  Update now
                </Button>
              )}
              <Button variant="secondary" loading={pressed || data.checking} onClick={look}>
                Look for a new version
              </Button>
              {data.checkedAt && (
                <span className="text-xs text-slate-500">Last looked: {date(data.checkedAt, true)}</span>
              )}
            </div>
          </>
        )
      )}

      {data.history.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">Last updates</h3>
          <ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {data.history.map((h) => (
              <li key={h.at} className="flex items-center justify-between gap-2 py-1.5">
                <span>
                  {date(h.at, true)}{" "}
                  <span className="font-mono text-xs text-slate-500">{h.to ? h.to.slice(0, 7) : ""}</span>
                </span>
                <Badge color={RESULT[h.result]?.color ?? "gray"}>{RESULT[h.result]?.label ?? h.result}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
      {asking && data.newest && (
        <AskUpdate
          version={data.newest}
          onClose={() => setAsking(false)}
          onStarted={() => {
            setAsking(false);
            reload();
          }}
        />
      )}
    </section>
  );
}

function AskUpdate({ version, onClose, onStarted }: { version: string; onClose: () => void; onStarted: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      await api("/system/update", { body: { password, version } });
      onStarted();
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Update now?"
      cancel
      footer={
        <Button loading={busy} disabled={!password} onClick={start}>
          Update now
        </Button>
      }
    >
      <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
        <li>
          First a backup is made. Then the new version is built. Everybody can keep working. This takes some minutes.
        </li>
        <li>
          Then the system closes for a short time, about 1 to 3 minutes. Workers see &quot;Updating, please wait&quot;.
        </li>
        <li>The best time is when few people work, like in the evening.</li>
      </ul>
      <Field label="Your login password">
        <Input
          type="password"
          autoComplete="current-password"
          data-field="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
    </Modal>
  );
}

function HelperMissing() {
  return (
    <div className="mt-3">
      <Alert kind="warn">
        <p className="font-medium">The update helper does not run yet.</p>
        <p className="mt-1">
          The button needs a small program on the server. Turn it on one time. Open the folder of the system on the
          server (on Windows: in Ubuntu), and run:
        </p>
        <code className="mt-2 block overflow-x-auto rounded bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100">
          bash update-helper.sh install
        </code>
        <p className="mt-2">Then wait a few seconds. This text goes away.</p>
      </Alert>
    </div>
  );
}
