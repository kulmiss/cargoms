import Link from "next/link";
import { Home, LogIn, MapPin, Search } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { isOn } from "@/lib/features";
import { ForceLight } from "./force-light";

export const dynamic = "force-dynamic";

// Public pages (no login): landing page, tracking and branch list. Same branding as the system.
// These pages are always light, whatever the phone or app theme is.
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  const b = s.branding;
  const [track, list] = await Promise.all([isOn("tracking"), isOn("public_branches")]);
  const links = [
    { href: "/", label: "Home", icon: Home, on: true },
    { href: "/track", label: "Track", icon: Search, on: track },
    { href: "/branches", label: "Branches", icon: MapPin, on: list },
  ].filter((l) => l.on);
  const logo = b.logoUrl ? (
    <img src={b.logoUrl} alt="" className="h-9 w-9 rounded object-contain" />
  ) : (
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand font-bold text-white">
      {b.name.slice(0, 1)}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Runs before the page shows, so there is no dark flash on a dark phone. */}
      <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.remove('dark')" }} />
      <ForceLight />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            {logo}
            <div className="min-w-0">
              <div className="font-bold">{b.name}</div>
              <div className="hidden truncate text-xs text-slate-500 md:block">{b.slogan}</div>
            </div>
          </Link>
          <nav className="ml-auto flex items-center gap-1 text-sm">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-label={l.label}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 font-medium text-slate-700 hover:bg-slate-100 sm:px-3"
              >
                <l.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{l.label}</span>
              </Link>
            ))}
            <Link
              href="/login"
              aria-label="Staff log in"
              className="ml-1 flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 font-medium text-slate-700 hover:bg-slate-50 sm:px-3"
            >
              <LogIn className="h-4 w-4" />
              <span className="hidden sm:inline">Log in</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-side text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-3">
              {logo}
              <span className="font-bold text-white">{b.name}</span>
            </div>
            <p className="mt-3 text-sm text-slate-400">{b.slogan}</p>
          </div>
          <FooterList
            title="Quick links"
            items={[...links.map((l) => ({ href: l.href, label: l.label })), { href: "/login", label: "Staff log in" }]}
          />
          <FooterList
            title="What we do"
            items={[{ label: "Air cargo" }, { label: "Tracking and SMS" }, { label: "Pick up at a branch" }]}
          />
          <div>
            <h3 className="font-semibold text-white">Contact us</h3>
            <p className="mt-3 text-sm text-slate-400">Call or visit your nearest branch. We are happy to help.</p>
            {list && (
              <Link
                href="/branches"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:underline"
              >
                <MapPin className="h-4 w-4" />
                Find a branch
              </Link>
            )}
          </div>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} {b.name}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}

function FooterList({ title, items }: { title: string; items: { href?: string; label: string }[] }) {
  return (
    <div>
      <h3 className="font-semibold text-white">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm">
        {items.map((i) => (
          <li key={i.label}>
            {i.href ? (
              <Link href={i.href} className="text-slate-400 hover:text-white">
                {i.label}
              </Link>
            ) : (
              <span className="text-slate-400">{i.label}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
