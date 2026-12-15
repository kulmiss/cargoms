import Link from "next/link";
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
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Runs before the page shows, so there is no dark flash on a dark phone. */}
      <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.remove('dark')" }} />
      <ForceLight />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            {b.logoUrl ? <img src={b.logoUrl} alt="" className="h-9 w-9 rounded object-contain" /> : <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand font-bold text-white">{b.name.slice(0, 1)}</div>}
            <div className="min-w-0">
              <div className="font-bold">{b.name}</div>
              <div className="hidden truncate text-xs text-slate-500 sm:block">{b.slogan}</div>
            </div>
          </Link>
          <nav className="ml-auto flex gap-1 text-sm">
            {track && <Link href="/track" className="rounded-lg px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100">Track</Link>}
            {list && <Link href="/branches" className="rounded-lg px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100">Branches</Link>}
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row">
          <span>© {new Date().getFullYear()} {b.name}</span>
          <nav className="flex gap-4 sm:ml-auto">
            {track && <Link href="/track" className="hover:text-slate-900">Track</Link>}
            {list && <Link href="/branches" className="hover:text-slate-900">Branches</Link>}
            <Link href="/login" className="hover:text-slate-900">Staff log in</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
