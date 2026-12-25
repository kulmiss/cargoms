"use client";
import { useApp } from "./app-context";
import { NAV } from "./nav";

/**
 * Can this person open this page? We use the same rules as the menu: null = yes, else the reason.
 * (The data is always protected by the server too. This stops people from seeing empty pages of other roles.)
 */
export function usePageRule() {
  const { can, on } = useApp();
  return (address: string): "perm" | "feature" | null => {
    const path = address.split(/[?#]/)[0];
    const item = NAV.flatMap((g) => g.items)
      .filter((i) => (i.href === "/" ? path === "/" : path === i.href || path.startsWith(i.href + "/")))
      .sort((a, b) => b.href.length - a.href.length)[0];
    if (!item) return null;
    if (item.feature && !on(item.feature)) return "feature";
    if (item.perm && ![item.perm].flat().some(can)) return "perm";
    return null;
  };
}

/** For links and buttons: canOpen("/pickup?code=ADD-48213"). A link to a page that does not open is not shown. */
export function useCanOpen() {
  const rule = usePageRule();
  return (address: string) => rule(address) === null;
}
