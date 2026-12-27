"use client";
// Settings, tab Driver phone alerts.
import { useState } from "react";
import useSWR from "swr";
import { api, fetcher, errorText } from "@/lib/client";
import { Alert, Button, Field, Modal, Skeleton, Textarea, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as PhoneAlertsGet } from "@/app/api/v1/settings/phone-alerts/route";

type Data = ApiData<typeof PhoneAlertsGet>;

export function PhoneAlerts({ onSaved }: { onSaved: () => void }) {
  const toast = useToast();
  const { data: d, mutate } = useSWR<Data>("/settings/phone-alerts", fetcher);
  const [key, setKey] = useState(""); // the saved key is never sent to the browser
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  if (!d) return <Skeleton />;
  const run = async (method: "PUT" | "DELETE", done: string) => {
    setBusy(true);
    try {
      const now = await api<Data>("/settings/phone-alerts", { method, ...(method === "PUT" ? { body: { key } } : {}) });
      setKey("");
      setAsking(false);
      toast.ok(done);
      onSaved();
      void mutate(now, { revalidate: false });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card max-w-2xl space-y-4 p-5">
      <p className="text-sm text-slate-500">
        The phone of a driver rings for a new, changed or cancelled trip, also when the driver app is closed. This uses
        Firebase, a free service of Google. Without it, drivers see the alerts only when the app is open.
      </p>
      {!d.canSave && (
        <Alert kind="warn">
          You cannot save yet. The server needs a secret called SETTINGS_KEY (16 letters or more). With Docker, update
          and start the system again: it makes the key by itself. Without Docker, add SETTINGS_KEY to the .env file and
          start again.
        </Alert>
      )}
      {d.keyUnreadable && (
        <Alert kind="danger">
          The saved key cannot be opened. SETTINGS_KEY in the .env file was changed or removed. Please paste the
          Firebase key again and save.
        </Alert>
      )}
      {d.ready ? (
        <Alert>
          Phone alerts are on. Firebase project: {d.project}. Phones that get alerts now: {d.phones}.
        </Alert>
      ) : (
        !d.keyUnreadable && <Alert kind="warn">Phone alerts are not set up yet.</Alert>
      )}
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Open console.firebase.google.com and open your project.</li>
        <li>Press the wheel, then Project settings, then Service accounts.</li>
        <li>Press &quot;Generate new private key&quot;. A file comes to your computer.</li>
        <li>Open the file with Notepad, copy all the text and paste it here. Then delete the file.</li>
      </ol>
      <Field
        label="Firebase key"
        hint={
          d.ready
            ? "A key is saved. It is never shown again. Paste a new one only to change it."
            : "Secret. It is locked (encrypted) when saved."
        }
      >
        <Textarea
          data-field="key"
          rows={5}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder={'{ "type": "service_account", ...'}
        />
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        {(d.ready || d.keyUnreadable) && (
          <Button variant="secondary" onClick={() => setAsking(true)}>
            Remove the key
          </Button>
        )}
        <Button loading={busy && !asking} disabled={!key.trim()} onClick={() => run("PUT", "Saved.")}>
          Save the key
        </Button>
      </div>
      <Modal open={asking} onClose={() => setAsking(false)} title="Remove the key?">
        <p className="text-sm">The phones of drivers do not ring any more when the app is closed.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setAsking(false)}>
            Keep it
          </Button>
          <Button variant="danger" loading={busy} onClick={() => run("DELETE", "Removed.")}>
            Remove
          </Button>
        </div>
      </Modal>
    </div>
  );
}
