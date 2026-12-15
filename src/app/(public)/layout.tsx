import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { isOn } from "@/lib/features";
import { ForceLight } from "./force-light";

export const dynamic = "force-dynamic";

// Public pages (no login): tracking and branch list. Same branding as the system.
// These pages are always light, whatever the phone or app theme is.
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  const b = s.branding;
  const [track, list] = await Promise.all([isOn("tracking"), isOn("public_branches")]);
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <ForceLight />
      <header className="bg-side text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          {b.logoUrl ? <img src={b.logoUrl} alt="" className="h-9 w-9 rounded object-contain" /> : <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand font-bold">{b.name.slice(0, 1)}</div>}
          <div className="min-w-0">
            <div className="font-semibold">{b.name}</div>
            <div className="truncate text-xs text-slate-400">{b.slogan}</div>
          </div>
          <nav className="ml-auto flex gap-1 text-sm">
            {track && <Link href="/track" className="rounded-lg px-3 py-1.5 hover:bg-white/10">Track</Link>}
            {list && <Link href="/branches" className="rounded-lg px-3 py-1.5 hover:bg-white/10">Branches</Link>}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
      <footer className="py-6 text-center text-xs text-slate-500">© {new Date().getFullYear()} {b.name}</footer>
    </div>
  );
}
