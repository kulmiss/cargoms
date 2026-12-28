"use client";
// "My emails" in the menu with your name: the own email address, and which emails this person wants.
import { useState } from "react";
import useSWR from "swr";
import { api, errorText, fetcher } from "@/lib/client";
import { Alert, Button, Checkbox, Field, Input, Modal, Skeleton, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET } from "@/app/api/v1/me/emails/route";

type Data = ApiData<typeof GET>;

export function MyEmails({ onClose }: { onClose: () => void }) {
  // Only read when the window opens: a new answer in the middle would throw away what the person typed.
  // And wait for the new answer: the old one from the last time would bring back an address that was changed since.
  const { data, isValidating } = useSWR<Data>("/me/emails", fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    dedupingInterval: 0,
  });
  if (data && !isValidating) return <Form d={data} onClose={onClose} />;
  return (
    <Modal open onClose={onClose} title="My emails" cancel="Close">
      <Skeleton rows={4} />
    </Modal>
  );
}

function Form({ d, onClose }: { d: Data; onClose: () => void }) {
  const toast = useToast();
  const [email, setEmail] = useState(d.email);
  const [off, setOff] = useState(d.kinds.filter((k) => !k.on).map((k) => k.key));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api("/me/emails", { method: "PUT", body: { email, off } });
      toast.ok(email.trim() && email.trim() !== d.email && d.ready ? "Saved. We send you an email now." : "Saved.");
      onClose();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="My emails"
      cancel
      footer={
        <Button loading={busy} onClick={save}>
          Save
        </Button>
      }
    >
      <div className="space-y-4">
        {!d.ready && (
          <Alert kind="warn">
            Emails do not go out yet. The super admin turns them on in Settings &gt; Email. You can save your address
            now.
          </Alert>
        )}
        <Field
          label="My email address"
          hint="Check it well: the emails can hold money numbers. Leave it empty to get no emails."
        >
          <Input
            data-field="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            autoComplete="email"
          />
        </Field>
        <div>
          <p className="mb-2 text-sm font-medium">Which emails do you want?</p>
          <ul className="space-y-3">
            {d.kinds.map((k) => (
              <li key={k.key}>
                <Checkbox
                  checked={k.always || !off.includes(k.key)}
                  disabled={k.always}
                  onChange={(on) => setOff(on ? off.filter((x) => x !== k.key) : [...off, k.key])}
                  label={
                    <>
                      <span className="block font-medium">{k.label}</span>
                      <span className="block text-xs text-slate-500">
                        {k.text}
                        {k.always && " This one is for safety, so it is always on."}
                      </span>
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
