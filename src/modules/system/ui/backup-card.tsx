"use client";
import { useState } from "react";
import { DatabaseBackup, Download, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-context";
import { Alert, Button, Checkbox, Confirm, Field, Input, Modal, Spinner, useToast } from "@/components/ui";
import { api, errorText } from "@/lib/client";
import { sizeText } from "@/modules/system/rules";
import type { SystemData } from "./update-card";

export function BackupCard({ data, reload }: { data: SystemData["backup"]; reload: () => void }) {
  const { date } = useApp();
  const toast = useToast();
  const [open, setOpen] = useState<null | "make" | "download" | "delete">(null);
  const [busy, setBusy] = useState(false);
  const w = data.work;
  const working = w.state === "working";
  const close = () => setOpen(null);
  const done = () => {
    close();
    reload();
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api("/system/backup", { method: "DELETE" });
      toast.ok("The file is deleted.");
      setTimeout(reload, 2500); // the backup box needs a moment
      close();
    } catch (e) {
      toast.error(errorText(e));
    }
    setBusy(false);
  };

  return (
    <section className="card p-4" aria-labelledby="backup-title">
      <h2 id="backup-title" className="flex items-center gap-2 font-semibold">
        <DatabaseBackup className="h-4 w-4" /> Backup of everything
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        One zip file with the database, the photos, the code, the secret keys and Excel lists. The daily backup still
        works by itself.
      </p>

      <div className="mt-3 space-y-3" role="status">
        {working && (
          <div className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <Spinner className="mt-0.5 shrink-0" />
            <div className="text-sm">
              <p className="font-medium">{w.message}</p>
              <p className="text-slate-500">You can leave this page. The work goes on.</p>
            </div>
          </div>
        )}
        {w.state === "failed" && <Alert kind="warn">{w.message}</Alert>}
        {data.file && (
          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <p className="break-all text-sm font-medium">{data.file.name}</p>
            <p className="text-sm text-slate-500">
              {sizeText(data.file.bytes)}, {data.file.photos ? "with photos" : "without photos"}. Made:{" "}
              {date(data.file.madeAt, true)}. It is deleted from the server after 24 hours.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button icon={<Download className="h-4 w-4" />} onClick={() => setOpen("download")}>
                Download
              </Button>
              <Button variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={() => setOpen("delete")}>
                Delete
              </Button>
            </div>
          </div>
        )}
      </div>

      {!data.works ? (
        <div className="mt-3">
          <Alert kind="warn">The backup box does not run. This button works only with Docker.</Alert>
        </div>
      ) : (
        !working && (
          <Button className="mt-4" variant={data.file ? "secondary" : "primary"} onClick={() => setOpen("make")}>
            {data.file ? "Make a new backup file" : "Make a backup file"}
          </Button>
        )
      )}

      {open === "make" && (
        <MakeFile replaces={!!data.file} inCloud={data.photosInCloud} onClose={close} onDone={done} />
      )}
      {open === "download" && <DownloadFile onClose={close} />}
      <Confirm
        open={open === "delete"}
        title="Delete the backup file?"
        text="It is deleted from the server. A copy that you downloaded stays with you."
        yes="Yes, delete it"
        danger
        loading={busy}
        onYes={remove}
        onNo={close}
      />
    </section>
  );
}

function MakeFile({
  replaces,
  inCloud,
  onClose,
  onDone,
}: {
  replaces: boolean;
  inCloud: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [one, setOne] = useState("");
  const [two, setTwo] = useState("");
  const [photos, setPhotos] = useState(!inCloud);
  const [busy, setBusy] = useState(false);
  const different = two.length > 0 && one !== two;
  const make = async () => {
    setBusy(true);
    try {
      await api("/system/backup", { body: { zipPassword: one, photos } });
      onDone();
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Make a backup file"
      cancel
      footer={
        <Button loading={busy} disabled={one.length < 12 || one !== two} onClick={make}>
          Make the file
        </Button>
      }
    >
      <div className="space-y-4">
        <Alert kind="warn">
          This file holds all customers, all money and all secret keys. Keep it in a safe place, and do not send it to
          anybody.
        </Alert>
        <Field label="A new password for the file" hint="12 letters or numbers, or more. Not your login password.">
          <Input
            type="password"
            autoComplete="new-password"
            data-field="zipPassword"
            value={one}
            onChange={(e) => setOne(e.target.value)}
          />
        </Field>
        <Field label="The same password again" error={different ? "The two passwords are not the same." : null}>
          <Input type="password" autoComplete="new-password" value={two} onChange={(e) => setTwo(e.target.value)} />
        </Field>
        <p className="text-sm font-medium">
          Write this password on paper. If it is lost, nobody can open the file, not even us.
        </p>
        {inCloud ? (
          <p className="text-sm text-slate-500">Your photos are in cloud storage. They are not in this file.</p>
        ) : (
          <Checkbox checked={photos} onChange={setPhotos} label="Put the photos in the file (it can get very big)" />
        )}
        {replaces && <p className="text-sm text-slate-500">The old file on the server is deleted.</p>}
      </div>
    </Modal>
  );
}

function DownloadFile({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const { url } = await api<{ url: string }>("/system/backup/open", { body: { password } });
      // The browser saves the file by itself. This page stays open.
      const a = document.createElement("a");
      a.href = url;
      a.download = "";
      document.body.append(a);
      a.click();
      a.remove();
      onClose();
      toast.ok("The download has started. Look in your browser's downloads.");
    } catch (e) {
      toast.error(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Download the backup file"
      cancel
      footer={
        <Button loading={busy} disabled={!password} onClick={start}>
          Download
        </Button>
      }
    >
      <Field label="Your login password">
        <Input
          type="password"
          autoComplete="current-password"
          data-field="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <p className="mt-3 text-sm text-slate-500">
        To open the file you need a free program: 7-Zip on Windows, or The Unarchiver on a Mac. Windows can not open it
        by itself. Then type the password of the file.
      </p>
    </Modal>
  );
}
