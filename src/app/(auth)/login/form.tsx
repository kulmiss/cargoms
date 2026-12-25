"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { api, errorStatus, errorText } from "@/lib/client";
import { safeNext } from "@/lib/safe-next";
import { usePageReady } from "@/lib/use-page-ready";
import { Alert, Button, Field } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { POST as Auth2faSetupPost } from "@/app/api/v1/auth/2fa/setup/route";

const DEMO_USERS = [
  { label: "Super admin", phone: "+251900000000" },
  { label: "Owner", phone: "+251911000001" },
  { label: "Branch manager (Bole, Addis Ababa)", phone: "+251911000010" },
  { label: "Counter worker (Bole, Addis Ababa)", phone: "+251911000011" },
  { label: "Branch manager (Dire Dawa)", phone: "+251911000020" },
  { label: "Driver (Addis Ababa)", phone: "+251911000060" },
  { label: "Driver (Dire Dawa)", phone: "+251911000061" },
];

export default function LoginForm({
  next,
  idle,
  demo,
  empty,
  canReset = true,
}: {
  next?: string;
  idle?: boolean;
  demo: boolean;
  empty?: boolean;
  /** "Password reset by SMS" is on (Feature Switches). When off, only a manager or admin can set a new password. */
  canReset?: boolean;
}) {
  const ready = usePageReady();
  // The boxes keep their own text (no "value"). With "value", React empties what people typed before the page was ready.
  // Never give these boxes a "name": the browser could then put the password in the address.
  const phoneBox = useRef<HTMLInputElement>(null);
  const passwordBox = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState({ phone: "", password: "" }); // for coming back from the code step
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Owner and super admin: after the password comes a code from the authenticator app.
  const [step, setStep] = useState<"password" | "code" | "setup" | "backup">("password");
  const [ticket, setTicket] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [fewLeft, setFewLeft] = useState<number | null>(null);

  const goIn = () => (location.href = safeNext(next));
  const backToPassword = (msg: string) => {
    setStep("password");
    setCode("");
    setSetup(null);
    setError(msg);
  };

  const submit = async (
    e?: React.FormEvent,
    p = phoneBox.current?.value ?? "",
    pw = passwordBox.current?.value ?? "",
  ) => {
    e?.preventDefault();
    setTyped({ phone: p, password: pw });
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ step?: "code" | "setup"; ticket?: string }>("/auth/login", {
        body: { phone: p, password: pw },
      });
      if (r.step === "code") {
        setTicket(r.ticket!);
        setStep("code");
      } else if (r.step === "setup") {
        setTicket(r.ticket!);
        setSetup(await api<ApiData<typeof Auth2faSetupPost>>("/auth/2fa/setup", { body: { ticket: r.ticket } }));
        setStep("setup");
      } else return goIn();
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  };

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (step === "setup") {
        const r = await api<{ backupCodes: string[] }>("/auth/2fa/confirm", { body: { ticket, code } });
        setBackupCodes(r.backupCodes);
        setStep("backup");
      } else {
        const r = await api<{ backupLeft?: number }>("/auth/login/code", { body: { ticket, code } });
        if (r.backupLeft !== undefined && r.backupLeft <= 3) {
          setFewLeft(r.backupLeft);
          setBusy(false);
          return;
        }
        return goIn();
      }
    } catch (err) {
      if (errorStatus(err) === 401 && /too long/.test(errorText(err))) backToPassword(errorText(err));
      else if (errorStatus(err) === 423) backToPassword(errorText(err));
      else setError(errorText(err));
    }
    setBusy(false);
  };

  if (fewLeft !== null)
    return (
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">You are logged in</h1>
        <Alert kind="warn" className="mt-4">
          You have only {fewLeft} backup code{fewLeft === 1 ? "" : "s"} left. Please ask the super admin to reset your
          app. Then you get new codes.
        </Alert>
        <Button size="lg" className="mt-6 w-full" onClick={goIn}>
          Continue
        </Button>
      </div>
    );

  if (step === "code" || step === "setup")
    return (
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldCheck className="h-6 w-6 text-brand" /> {step === "setup" ? "Set up your app" : "Type your code"}
        </h1>
        {step === "setup" ? (
          <div className="mt-2 space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <p>Your account needs a second check. You do this once.</p>
            <p>
              <b>1.</b> On your phone, open an authenticator app (for example Google Authenticator or Microsoft
              Authenticator). If you don&apos;t have one, get it free from the app store.
            </p>
            <p>
              <b>2.</b> In the app, tap <b>+</b> and scan this picture:
            </p>
            {setup && (
              <div className="flex flex-col items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={setup.qr}
                  alt="QR code for the authenticator app"
                  width={200}
                  height={200}
                  className="rounded-lg border bg-white p-1"
                />
                <div className="text-xs text-slate-500">Can&apos;t scan? Type this key in the app:</div>
                <code
                  className="select-all break-all rounded bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800"
                  data-testid="totp-secret"
                >
                  {setup.secret}
                </code>
              </div>
            )}
            <p>
              <b>3.</b> Type the 6-digit code that the app shows.
            </p>
          </div>
        ) : (
          <p className="mt-1 text-sm text-slate-500">
            Open the authenticator app on your phone and type the 6-digit code. Lost your phone? Type one of your backup
            codes.
          </p>
        )}
        <form onSubmit={sendCode} className="mt-6 space-y-4">
          <Field label={step === "setup" ? "Code from the app" : "Code"}>
            <input
              className="input h-11 text-center text-lg tracking-widest"
              inputMode={step === "setup" ? "numeric" : "text"}
              autoComplete="one-time-code"
              maxLength={20}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoFocus
            />
          </Field>
          {error && <Alert kind="danger">{error}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            {step === "setup" ? "Turn on" : "Log in"}
          </Button>
          <button
            type="button"
            onClick={() => backToPassword("")}
            className="w-full text-center text-sm text-brand hover:underline"
          >
            Back
          </button>
        </form>
      </div>
    );

  if (step === "backup")
    return (
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldCheck className="h-6 w-6 text-green-600" /> Your app is on
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          These are your <b>backup codes</b>. If you lose your phone, you can log in with one of them. Each code works
          only once.
        </p>
        <Alert kind="warn" className="mt-4">
          Write them on paper or save them in a safe place now. You will not see them again.
        </Alert>
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border p-3 font-mono text-sm" data-testid="backup-codes">
          {backupCodes.map((c) => (
            <span key={c} className="select-all text-center">
              {c}
            </span>
          ))}
        </div>
        <Button size="lg" className="mt-6 w-full" onClick={goIn}>
          I saved them. Continue
        </Button>
      </div>
    );

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
      <p className="mt-1 text-sm text-slate-500">Use your phone number and password.</p>
      {empty && (
        <Alert kind="warn" className="mt-4">
          This system has no accounts yet. Open the file <b>.env</b>, write SUPERADMIN_PHONE and SUPERADMIN_PASSWORD,
          then start the system again. See the setup guide.
        </Alert>
      )}
      {idle && <Alert className="mt-4">You were logged out because you did not use the system for a while.</Alert>}
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="Phone number">
          <input
            className="input h-11"
            type="tel"
            inputMode="tel"
            autoComplete="username"
            placeholder="0911 223 344"
            ref={phoneBox}
            defaultValue={typed.phone || undefined}
            autoFocus
          />
        </Field>
        {/* Grid: "Forgot password?" shows beside the label, but comes AFTER the password box for the Tab key. */}
        <div className="grid grid-cols-[1fr_auto] items-baseline">
          <label htmlFor="login-password" className="label col-start-1 row-start-1">
            Password
          </label>
          <div className="relative col-span-2 row-start-2">
            <input
              id="login-password"
              className="input h-11 pr-11"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              ref={passwordBox}
              defaultValue={typed.password || undefined}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {canReset ? (
            <Link
              href="/forgot"
              className="col-start-2 row-start-1 mb-1 text-sm font-medium text-brand hover:underline"
            >
              Forgot password?
            </Link>
          ) : (
            <span className="col-start-2 row-start-1 mb-1 text-sm text-slate-500">
              Forgot password? Ask your manager.
            </span>
          )}
        </div>
        {error && <Alert kind="danger">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!ready}>
          Log in
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Customer?{" "}
        <Link href="/track" className="font-medium text-brand hover:underline">
          Track a shipment
        </Link>
      </p>
      {demo && (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
          <div className="mb-2 text-xs font-semibold text-slate-500">Demo accounts (password: demo1234)</div>
          <div className="grid gap-1">
            {DEMO_USERS.map((u) => (
              <button
                key={u.phone}
                onClick={() => submit(undefined, u.phone, "demo1234")}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>{u.label}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{u.phone}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
