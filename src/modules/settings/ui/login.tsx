"use client";
// Settings, tab Login safety.
import { useState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { useApp } from "@/components/app-context";
import { LOGIN_LIMITS_RANGE as R } from "@/lib/login-guard";
import { type Settings, useSave, numberOrEmpty } from "@/modules/settings/ui/shared";

// Login safety: how many wrong passwords lock an account, and for how long. Only the super admin can change it.
export function LoginSafety({ s, onSaved }: { s: Settings["settings"]; onSaved: () => void }) {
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
              save({
                loginLimits: {
                  wrongPasswords: numberOrEmpty(f.wrongPasswords),
                  lockMinutes: numberOrEmpty(f.lockMinutes),
                },
              })
            }
          >
            Save login safety
          </Button>
        </div>
      )}
    </div>
  );
}
