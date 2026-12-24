"use client";
// Windows that open on top of the page (small windows, side panels, menus).
// Only the TOP one listens to the Esc key and to the phone's Back button.
import { useEffect, useRef, type RefObject } from "react";

type Layer = { close: () => void };
const stack: Layer[] = [];

/** While "open" is true, Esc closes this window. If another window is on top of it, only that one closes. */
export function useEsc(open: boolean, onClose: () => void) {
  const last = useRef(onClose);
  useEffect(() => {
    last.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const me: Layer = { close: () => last.current() };
    stack.push(me);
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
  }, [open]);
}

/**
 * The Back button closes the side panel, not the page. We add one step to the browser history when the panel
 * opens. Back takes that step away, and then we close the panel. If a small window is open on top of the panel,
 * Back closes only that window. Returns the function that the X button must call.
 */
export function useBackCloses(onClose: () => void) {
  const last = useRef(onClose);
  useEffect(() => {
    last.current = onClose;
  });
  const mine = useRef("");
  useEffect(() => {
    const id = `${Date.now()}-${Math.random()}`;
    mine.current = id;
    const add = () => window.history.pushState({ ...window.history.state, sidePanel: id }, "");
    add();
    // This panel itself joins the stack just after this line, so it counts too.
    const depth = stack.length + 1;
    const h = () => {
      if (window.history.state?.sidePanel === id) return;
      if (stack.length > depth) {
        add();
        stack[stack.length - 1].close();
      } else last.current();
    };
    window.addEventListener("popstate", h);
    return () => {
      window.removeEventListener("popstate", h);
      // The panel was closed in another way (for example after "Save"): take our step away too.
      // We wait a moment: if the person goes to another page, that page is the newest step and we do nothing.
      setTimeout(() => {
        if (mine.current === id && window.history.state?.sidePanel === id) window.history.back();
      }, 0);
    };
  }, []);
  return () => {
    if (window.history.state?.sidePanel === mine.current) window.history.back();
    else last.current();
  };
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

/** Remembers how each box in a window or form looked at first, so we know if the person typed or picked something. */
export function useTyped(onFirst?: () => void) {
  const first = useRef(new Map<Box, string | boolean>());
  const own = (e: React.SyntheticEvent<HTMLElement>) => {
    const t = e.target;
    const ok = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
    // A search box, or a box of another window on top of this one, does not count.
    return ok && e.currentTarget.contains(t) && !t.closest("[data-search]") ? t : null;
  };
  const ticks = (t: Box): t is HTMLInputElement => t.type === "checkbox" || t.type === "radio";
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
        if (!first.current.has(t) && !(t instanceof HTMLSelectElement))
          first.current.set(t, ticks(t) ? !t.checked : t.defaultValue);
      },
      // Not in the function above: a screen update at that early moment would throw away the first letter typed.
      onInput: (e: React.FormEvent<HTMLElement>) => {
        if (own(e)) onFirst?.();
      },
    },
    typed: () => [...first.current].some(([el, was]) => el.isConnected && (ticks(el) ? el.checked : el.value) !== was),
  };
}
