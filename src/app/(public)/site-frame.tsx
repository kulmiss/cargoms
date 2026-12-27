import Link from "next/link";
import { Package } from "lucide-react";
import { decorationNow } from "@/lib/decorations";
import { SmallDecoration } from "@/components/decoration";
import { websiteColors } from "@/lib/website";
import type { PublicData } from "./data";
import { ForceLight } from "./force-light";
import { SiteNav } from "./site-nav";
import "./site.css";

/** The top bar, the end and the colors of every public page. Also used by the preview of the super admin. */
export function SiteFrame({ data, children }: { data: PublicData; children: React.ReactNode }) {
  const { settings, name, track, list } = data;
  const links = [
    ...(track ? [{ href: "/track", label: "Track" }] : []),
    { href: "/how-it-works", label: "How it works" },
    ...(list ? [{ href: "/branches", label: "Branches" }] : []),
    { href: "/cannot-send", label: "What you can't send" },
    { href: "/about", label: "About us" },
  ];
  const event = decorationNow(settings.decoration);
  const logo = (
    <Link href="/" className="logo">
      {settings.branding.logoUrl ? (
        <img src={settings.branding.logoUrl} alt="" />
      ) : (
        <i>
          <Package className="ic" />
        </i>
      )}
      <span>{name}</span>
    </Link>
  );

  return (
    <div className="site" style={websiteColors(settings.website)}>
      {/* Runs before the page shows, so there is no dark flash on a dark phone. */}
      <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.remove('dark')" }} />
      <ForceLight />
      <header>
        <div>
          {logo}
          {event && <SmallDecoration event={event.key} className="mb-auto ml-2 shrink-0" />}
          <SiteNav links={[{ href: "/", label: "Home" }, ...links, { href: "/contact", label: "Help" }]} />
        </div>
      </header>
      <main>{children}</main>
      <footer className="foot">
        <div>
          <div>
            {logo}
            <p>{settings.branding.slogan}</p>
          </div>
          <ul>
            {[...links, { href: "/contact", label: "Help and contact" }, { href: "/login", label: "Staff log in" }].map(
              (l) => (
                <li key={l.href}>
                  <Link href={l.href}>{l.label}</Link>
                </li>
              ),
            )}
          </ul>
        </div>
        <small>
          © {new Date().getFullYear()} {name}. All rights reserved.
        </small>
      </footer>
    </div>
  );
}
