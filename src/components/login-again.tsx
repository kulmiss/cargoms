"use client";
// The login can end while a form is half filled. Before, Save went to the login page and everything typed was lost.
import { useEffect, useState } from "react";
import { useSWRConfig } from "swr";
import { api, errorStatus, errorText, onLoggedOut } from "@/lib/client";
import { useApp } from "./app-context";
import { anythingTyped } from "./layers";
import { leaveNow } from "./leave-guard";
import { Alert, Button, Field, Input, Modal, useToast } from "./ui";

let ask: (() => void) | null = null;
let leaving = false;
// Something is typed on this page: ask for the password here. Nothing typed: go to the login page at once.
onLoggedOut(() => {
  if (leaving) return true; // we are already on the way to the login page
  if (ask && anythingTyped()) {
    ask();
    return true;
  }
  leaveNow();
  return false;
});

/**
 * Logs out and opens the login page. Other requests of this page can get "not logged in" at the same moment.
 * They must not open the login page in their own way: then the words "you were logged out" are lost.
 */
export async function logOut(to: string) {
  leaving = true;
  await api("/auth/logout", { method: "POST" }).catch(() => {});
  leaveNow();
  location.href = to;
}

/**
 * The button "Log out". Gives the problem when it did not work, and stays on the page. Before, without internet it
 * looked like a log out, but the login was still there: the next person on this computer was in.
 */
export async function pressLogOut(): Promise<string | null> {
  leaving = true;
  try {
    await api("/auth/logout", { method: "POST" });
  } catch (e) {
    if (errorStatus(e) !== 401) {
      leaving = false;
      return `You are still logged in. ${errorText(e)}`;
    }
  }
  leaveNow();
  location.href = "/login";
  return null;
}

/** "Please log in again", on top of the form. The form and its text stay. */
export function LoginAgain() {
  const { user } = useApp();
  const { mutate } = useSWRConfig();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  // Owner and super admin also type the code from their app.
  const [ticket, setTicket] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    ask = () => setOpen(true);
    return () => {
      ask = null;
    };
  }, []);
  const close = () => {
    setOpen(false);
    setPassword("");
    setTicket("");
    setCode("");
    setError(null);
  };
  const login = async () => {
    setBusy(true);
    setError(null);
    try {
      if (ticket) await api("/auth/login/code", { body: { ticket, code } });
      else {
        const r = await api<{ step?: "code" | "setup"; ticket?: string }>("/auth/login", {
          body: { phone: user.phone, password },
        });
        if (r.step === "code") return setTicket(r.ticket!);
        if (r.step) {
          // A new code app must be set up. That is only on the login page.
          leaveNow();
          location.href = "/login";
          return;
        }
      }
      close();
      toast.ok("You are logged in again. Now press Save again.");
      void mutate(() => true); // load the lists again
    } catch (e) {
      setError(errorText(e));
      if (ticket && /too long/.test(errorText(e))) setTicket(""); // start again with the password
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={close}
      title="Please log in again"
      noBackStep
      footer={
        <Button loading={busy} onClick={login}>
          Log in
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="text-sm">
          Your login has ended. <b>What you typed is still here.</b> Log in again, then press Save again.
        </p>
        {error && <Alert kind="danger">{error}</Alert>}
        {ticket ? (
          <Field key="code" label="Code from your authenticator app">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoFocus
            />
          </Field>
        ) : (
          <Field key="password" label={`Password of ${user.name} (${user.phone})`}>
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          </Field>
        )}
      </div>
    </Modal>
  );
}

// ---------- Auto logout after no use ----------
const LAST_USE = "last-use"; // shared by all tabs: work in one tab keeps the other tabs logged in too

/** Logs out after "minutes" with no use. One minute before, it asks, so nobody loses a half-filled form by surprise. */
export function IdleLogout({ minutes }: { minutes: number }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!minutes) return;
    let last = Date.now();
    let told = 0;
    const tell = () => {
      told = last;
      try {
        localStorage.setItem(LAST_USE, String(last));
      } catch {}
    };
    tell();
    const bump = () => {
      last = Date.now();
      setLeft(null);
      if (last - told > 5_000) tell();
    };
    const evs = ["mousemove", "keydown", "touchstart", "scroll", "click"];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const total = minutes * 60_000;
    const warn = Math.min(60_000, total / 2);
    const t = setInterval(async () => {
      let other = 0;
      try {
        other = Number(localStorage.getItem(LAST_USE)) || 0;
      } catch {}
      const rest = Math.max(last, other) + total - Date.now();
      if (rest > 0) return setLeft(rest <= warn ? Math.ceil(rest / 1000) : null);
      clearInterval(t);
      await logOut("/login?idle=1");
    }, 1_000);
    return () => {
      clearInterval(t);
      evs.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [minutes]);
  return (
    <Modal
      open={left !== null}
      onClose={() => setLeft(null)}
      title="Are you still there?"
      noBackStep
      footer={<Button onClick={() => setLeft(null)}>Stay logged in</Button>}
    >
      <p className="text-sm">
        You did not use the system for a while. You will be logged out in <b>{left} seconds</b>. What is not saved will
        be lost.
      </p>
    </Modal>
  );
}
