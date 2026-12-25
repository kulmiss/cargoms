"use client";
// A half-filled form must not be lost by one wrong tap. When the person leaves the page, we ask first.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { rememberAddress, restoreAddress } from "@/lib/address";
import { useTyped } from "./layers";
import { Confirm } from "./ui";

/** The form on this page asks before it is lost. null = nothing to lose. */
let ask: ((go: () => void) => void) | null = null;
let logout = false;

/** For code that changes the page without a link (keyboard shortcuts, search): asks first if a form is half filled. */
export function leaveTo(go: () => void) {
  if (ask) ask(go);
  else go();
}
/** Log out never waits for an answer. */
export function leaveNow() {
  logout = true;
}

/**
 * Put {...watch} on the box around the form, and {dialog} inside it.
 * text = what is not saved. off = the form is saved, so there is nothing to lose.
 * saved() = call it after a save, when the form stays on the page.
 * check(go) = for a change on the same page (another tab, another day): asks first if something is typed.
 */
export function useLeaveGuard(
  text: string,
  off = false,
): {
  watch: ReturnType<typeof useTyped>["watch"];
  dialog: React.ReactNode;
  typed: () => boolean;
  saved: () => void;
  check: (go: () => void) => void;
} {
  const router = useRouter();
  const [touched, setTouched] = useState(false);
  const [go, setGo] = useState<null | (() => void)>(null);
  const { watch, typed, forget } = useTyped(() => setTouched(true), off);
  const typedNow = useRef(typed);
  useEffect(() => {
    typedNow.current = () => !off && typed();
  });

  useEffect(() => {
    if (!touched) return;
    const id = `${Date.now()}`;
    const mine = () => window.history.state?.leaveGuard === id;
    const add = () => window.history.pushState({ ...window.history.state, leaveGuard: id }, "");
    let left = false;
    const leave = (then: () => void) => () => {
      left = true;
      ask = null;
      then();
    };
    const guard = (then: () => void) => (typedNow.current() ? setGo(() => leave(then)) : leave(then)());
    ask = guard;
    // Links in the menu and on the page.
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a");
      if (!a || left || a.target === "_blank" || a.hasAttribute("download") || e.button !== 0) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.origin !== location.origin) return;
      if (!typedNow.current()) return;
      e.preventDefault();
      e.stopPropagation();
      guard(() => router.push(a.pathname + a.search + a.hash));
    };
    // The Back button: we add one step, so the first Back only asks. When there is nothing to lose (the shipment is
    // saved), we go back one more step at once. We never take the step away ourselves: that would stop a link that the
    // person pressed just then.
    add();
    rememberAddress();
    const back = () => {
      if (left || mine()) return;
      if (!typedNow.current()) {
        leave(() => window.history.back())();
        return;
      }
      restoreAddress(); // the step before can hold an older address (another tab of this page)
      add();
      setGo(() => leave(() => window.history.go(-2)));
    };
    // Closing the tab or a refresh: the browser asks in its own words.
    const unload = (e: BeforeUnloadEvent) => {
      if (!logout && typedNow.current()) e.preventDefault();
    };
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", back);
    window.addEventListener("beforeunload", unload);
    return () => {
      ask = null;
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", back);
      window.removeEventListener("beforeunload", unload);
    };
  }, [touched, router]);

  return {
    watch,
    typed,
    saved: forget,
    check: (then) => {
      if (!typed()) return then();
      setGo(() => () => {
        forget();
        then();
      });
    },
    dialog: (
      <Confirm
        open={!!go}
        // This question has its own Back step (see above), so it does not add the step of a normal window.
        noBackStep
        title="Leave without saving?"
        text={`${text} If you leave now, you lose what you typed.`}
        yes="Leave and lose it"
        danger
        onNo={() => setGo(null)}
        onYes={() => {
          setGo(null);
          go?.();
        }}
      />
    ),
  };
}
