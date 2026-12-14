"use client";
import Link from "next/link";
import { useState } from "react";
import { Phone, Lock } from "lucide-react";
import { api } from "@/lib/client";
import { Alert, Button, Field } from "@/components/ui";

const DEMO_USERS = [
  { label: "Super admin", phone: "+251900000000" },
  { label: "Owner", phone: "+251911000001" },
  { label: "Branch manager (Bole, Addis Ababa)", phone: "+251911000010" },
  { label: "Counter worker (Bole, Addis Ababa)", phone: "+251911000011" },
  { label: "Branch manager (Dire Dawa)", phone: "+251911000020" },
  { label: "Driver (Addis Ababa)", phone: "+251911000060" },
  { label: "Driver (Dire Dawa)", phone: "+251911000061" },
];

export default function LoginForm({ next, idle, demo, empty }: { next?: string; idle?: boolean; demo: boolean; empty?: boolean }) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e?: React.FormEvent, p = phone, pw = password) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/login", { body: { phone: p, password: pw } });
      location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
      <p className="mt-1 text-sm text-slate-500">Use your phone number and password.</p>
      {empty && (
        <Alert kind="warn" className="mt-4">
          This system has no accounts yet. Open the file <b>.env</b>, write SUPERADMIN_PHONE and SUPERADMIN_PASSWORD, then start the system again. See the setup guide.
        </Alert>
      )}
      {idle && <Alert className="mt-4">You were logged out because you did not use the system for a while.</Alert>}
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="Phone number">
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input h-11 pl-9" type="tel" inputMode="tel" autoComplete="username" placeholder="0911 223 344" value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus />
          </div>
        </Field>
        <Field label="Password">
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input h-11 pl-9" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </Field>
        {error && <Alert kind="danger">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" loading={busy}>Log in</Button>
        <div className="text-center">
          <Link href="/forgot" className="text-sm text-brand hover:underline">I forgot my password</Link>
        </div>
      </form>
      {demo && (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
          <div className="mb-2 text-xs font-semibold text-slate-500">Demo accounts (password: demo1234)</div>
          <div className="grid gap-1">
            {DEMO_USERS.map((u) => (
              <button key={u.phone} onClick={() => submit(undefined, u.phone, "demo1234")} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
                <span>{u.label}</span>
                <span className="text-xs text-slate-400">{u.phone}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
