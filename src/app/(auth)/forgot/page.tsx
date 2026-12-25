"use client";
import { PASSWORD_HINT } from "@/lib/password-hint";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, errorText } from "@/lib/client";
import { usePageReady } from "@/lib/use-page-ready";
import { Alert, Button, LinkButton, Field, Input } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { POST as AuthForgotPost } from "@/app/api/v1/auth/forgot/route";

export default function ForgotPage() {
  const ready = usePageReady();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const phoneBox = useRef<HTMLInputElement>(null); // keeps its own text, like on the login page
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // "Send the code again" waits a little: an SMS can take some time, and each one costs money.
  const [wait, setWait] = useState(0);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const ask = async (to: string) => {
    const r = await api<ApiData<typeof AuthForgotPost>>("/auth/forgot", { body: { phone: to } });
    setDemoCode(r.demoCode ?? null);
    setWait(30);
    setStep(2);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Set a new password</h1>
      {step === 1 && (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const phone = phoneBox.current?.value ?? "";
            setPhone(phone);
            setAgain(false);
            run(() => ask(phone));
          }}
        >
          <p className="text-sm text-slate-500">Type your phone number. We will send you a code by SMS.</p>
          <Field label="Phone number">
            <Input type="tel" ref={phoneBox} defaultValue={phone || undefined} autoFocus />
          </Field>
          {error && <Alert kind="danger">{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={busy} disabled={!ready}>
            Send me a code
          </Button>
        </form>
      )}
      {step === 2 && (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("/auth/reset", { body: { phone, code, password } });
              setStep(3);
            });
          }}
        >
          <p className="text-sm text-slate-500">
            If <b>{phone}</b> has an account, {again ? "a new code" : "a code"} was sent by SMS. It works for 15
            minutes.{" "}
            <button
              type="button"
              className="font-medium text-brand hover:underline"
              onClick={() => {
                setError(null);
                setCode("");
                setStep(1);
              }}
            >
              Change the number
            </button>
          </p>
          {demoCode && (
            <Alert kind="warn">
              Demo site: there are no real SMS. Your code is <b>{demoCode}</b>.
            </Alert>
          )}
          <Field label="Code from SMS">
            <Input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          </Field>
          <Field label="New password" hint={PASSWORD_HINT}>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          {error && <Alert kind="danger">{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={busy}>
            Save new password
          </Button>
          <button
            type="button"
            disabled={busy || wait > 0}
            onClick={() =>
              run(async () => {
                await ask(phone);
                setCode("");
                setAgain(true);
              })
            }
            className="w-full py-1 text-center text-sm text-brand hover:underline disabled:text-slate-500 disabled:no-underline"
          >
            {wait > 0 ? `No SMS? Send the code again in ${wait} seconds` : "No SMS? Send the code again"}
          </button>
        </form>
      )}
      {step === 3 && (
        <div className="mt-6 space-y-4">
          <Alert kind="ok">Your new password is saved. Your account is also unlocked.</Alert>
          <LinkButton href="/login" className="w-full" size="lg">
            Go to log in
          </LinkButton>
        </div>
      )}
      <div className="mt-6 text-center">
        <Link href="/login" className="text-sm text-brand hover:underline">
          Back to log in
        </Link>
      </div>
    </div>
  );
}
