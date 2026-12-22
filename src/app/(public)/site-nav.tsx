"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";

// The menu at the top. On a phone it opens with a button and closes when a page is picked.
export function SiteNav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  // The server shows "/" from the folder "/welcome", so both mean Home. "/t/CODE" belongs to Track.
  const at = path === "/welcome" ? "/" : path.startsWith("/t/") ? "/track" : path;
  return (
    <div className={open ? "open contents" : "contents"}>
      <button
        type="button"
        className="menu"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="site-nav"
        onClick={() => setOpen(!open)}
      >
        {open ? <X className="ic" /> : <Menu className="ic" />}
      </button>
      <nav id="site-nav" aria-label="Main menu">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={at === l.href ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {l.label}
          </Link>
        ))}
        <Link href="/login" className="staff">
          Staff log in
        </Link>
      </nav>
    </div>
  );
}
