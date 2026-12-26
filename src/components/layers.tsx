"use client";
// Windows that open on top of the page (small windows, side panels, menus).
// Only the TOP one listens to the Esc key and to the phone's Back button.
import { useEffect, useRef, type RefObject } from "react";
import { rememberAddress, restoreAddress } from "@/lib/address";

/** close() gives "stays" when the window does not close, because the typed text is not saved. */
type Close = () => void | "stays";
type Layer = { close: Close; back: boolean };
const stack: Layer[] = [];

/**
 * While "open" is true, Esc closes this window. If another window is on top of it, only that one closes.
 * back = the Back button of the phone closes it too (and does not leave the page).
 */
export function useEsc(open: boolean, onClose: Close, back = false) {
  const last = useRef(onClose);
  useEffect(() => {
    last.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const me: Layer = { close: () => last.current(), back };
    stack.push(me);
    if (back) addStep();
    const h = (e: KeyboardEvent) => {
      // One press closes one window: the first listener that acts marks the key press as used.
      if (e.key !== "Escape" || e.defaultPrevented || stack[stack.length - 1] !== me) return;
      e.preventDefault();
      me.close();
    };
    window.addEventListener("keydown", h);
    return () => {
      window.removeEventListener("keydown", h);
      stack.splice(stack.indexOf(me), 1);
    };
  }, [open, back]);
}

// ---------- The Back button closes a window, not the page ----------
// When a window opens, we add one step to the browser history. Back takes that step away, and then we close the window.
// All windows share one step. When a window is closed in another way (X, Save), the step stays there, and the next
// window uses it again. If the person then presses Back, we go back one more step at once, so one press is enough.
// We never take the step away ourselves: that would stop a link that the person pressed just then.
type Marks = { windowStep?: string; underStep?: string };
const marks = () => (window.history.state ?? {}) as Marks;
/** The step we stand on now ("" = a normal page). */
let step = "";
let listening = false;

function addStep() {
  if (!listening) {
    listening = true;
    step = marks().windowStep ?? "";
    window.addEventListener("popstate", onBack);
  }
  if (marks().windowStep) return; // left over from the window before
  const id = `${Date.now()}-${Math.random()}`;
  window.history.replaceState({ ...window.history.state, underStep: id }, "");
  window.history.pushState({ ...window.history.state, underStep: undefined, windowStep: id }, "");
  step = id;
  rememberAddress();
}

function onBack() {
  const was = step;
  step = marks().windowStep ?? "";
  if (!was || step || marks().underStep !== was) return;
  const top = stack[stack.length - 1];
  if (!stack.some((x) => x.back)) {
    window.history.back(); // no window is open: this step was only left over
    return;
  }
  // This step can hold an older address: the person searched or filtered after the step was made.
  restoreAddress();
  const others = stack.some((x) => x.back && x !== top);
  // This window stays, or another one is still open: then Back must work again.
  if (top.close() === "stays" || others) addStep();
}

let locks = 0;
/** While "on" is true, the page behind the window does not scroll. */
export function useStillPage(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    if (locks++ === 0) root.style.overflow = "hidden";
    return () => {
      if (--locks === 0) root.style.overflow = "";
    };
  }, [on]);
}

/** Keyboard: the cursor goes into the window, Tab stays inside it, and it goes back to its old place at the end. */
export function useFocusInside(box: RefObject<HTMLElement | null>, before: Element | null) {
  useEffect(() => {
    const el = box.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    return () => {
      // On a phone, going back to a text box would open the keyboard. Then we leave it.
      const text = before instanceof HTMLInputElement || before instanceof HTMLTextAreaElement;
      if (text && window.matchMedia("(pointer: coarse)").matches) return;
      if (before instanceof HTMLElement && before.isConnected && before !== document.body)
        before.focus({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

export function keepTabInside(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== "Tab" || !e.currentTarget.contains(e.target as Node)) return;
  const all = [
    ...e.currentTarget.querySelectorAll<HTMLElement>("a[href],button,input,select,textarea,[tabindex='0']"),
  ].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent !== null);
  if (!all.length) return;
  const [first, end] = [all[0], all[all.length - 1]];
  const at = document.activeElement;
  if (e.shiftKey ? at === first || at === e.currentTarget : at === end) {
    e.preventDefault();
    (e.shiftKey ? end : first).focus();
  }
}

type Box = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** All windows and forms on the screen now. Each one says if something is typed in it and not saved. */
const forms = new Set<() => boolean>();
export const anythingTyped = () => [...forms].some((typed) => typed());

/**
 * Remembers how each box in a window or form looked at first, so we know if the person typed or picked something.
 * off = the form is saved, so there is nothing to lose.
 */
export function useTyped(onFirst?: () => void, off = false) {
  const first = useRef(new Map<Box, string | boolean>());
  // Things that are not a box: on/off buttons (how they were at first), and buttons marked "data-change".
  const switches = useRef(new Map<Element, string | null>());
  const own = (e: React.SyntheticEvent<HTMLElement>) => {
    const t = e.target;
    const ok = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
    // A search box, a box that saves at once, or a box of another window on top of this one, does not count.
    return ok && e.currentTarget.contains(t) && !t.closest("[data-search],[data-now]") ? t : null;
  };
  const isOff = useRef(off);
  useEffect(() => {
    isOff.current = off;
  });
  useEffect(() => {
    const mine = () => !isOff.current && typed();
    forms.add(mine);
    return () => void forms.delete(mine);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ticks = (t: Box): t is HTMLInputElement => t.type === "checkbox" || t.type === "radio";
  const typed = () =>
    [...first.current].some(([el, was]) => el.isConnected && (ticks(el) ? el.checked : el.value) !== was) ||
    [...switches.current].some(
      ([el, was]) => was === null || (el.isConnected && el.getAttribute("aria-checked") !== was),
    );
  return {
    watch: {
      // A list (select) does not keep its old value, so we remember it when the person goes to it.
      onFocusCapture: (e: React.FocusEvent<HTMLElement>) => {
        const t = own(e);
        if (t instanceof HTMLSelectElement && !first.current.has(t)) first.current.set(t, t.value);
      },
      // At this moment "defaultValue" is still the text from before this key press.
      onInputCapture: (e: React.FormEvent<HTMLElement>) => {
        const t = own(e);
        if (!t) return;
        // A photo box is empty again after the photo is taken, so we remember that a photo came.
        if (t.type === "file") switches.current.set(t, null);
        else if (!first.current.has(t) && !(t instanceof HTMLSelectElement))
          first.current.set(t, ticks(t) ? !t.checked : t.defaultValue);
      },
      // Not in the function above: a screen update at that early moment would throw away the first letter typed.
      onInput: (e: React.FormEvent<HTMLElement>) => {
        if (own(e)) onFirst?.();
      },
      onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
        const b = (e.target as Element).closest("[role=switch],[data-change]");
        if (!b || !e.currentTarget.contains(b) || b.closest("[data-now]") || switches.current.has(b)) return;
        // A "data-change" button has no on/off, so it always counts as a change.
        switches.current.set(b, b.getAttribute("aria-checked"));
      },
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        const b = (e.target as Element).closest("[role=switch],[data-change]");
        if (b && switches.current.has(b)) onFirst?.();
      },
    },
    typed,
    /** The form is saved (or thrown away): what is in the boxes now is the new start. */
    forget: () => {
      first.current.clear();
      switches.current.clear();
    },
  };
}
