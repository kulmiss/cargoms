import { getSettings } from "@/lib/settings";
import { ThemeSwitch } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  const b = s.branding;
  const demo = process.env.DEMO_MODE === "true";
  return (
    <div id="staff-look" className="grid min-h-screen lg:grid-cols-2">
      <div className="relative flex flex-col px-4 py-6 sm:px-12 sm:py-8">
        <div className="flex items-center gap-2">
          {b.logoUrl ? <img src={b.logoUrl} alt="" className="h-10 w-10 rounded object-contain" /> : <div className="grid h-10 w-10 place-items-center rounded-lg bg-brand text-lg font-bold text-white">{b.name.slice(0, 1)}</div>}
          <div>
            <div className="font-semibold">{b.name}</div>
            <div className="text-xs text-slate-500">{b.slogan}</div>
          </div>
          <div className="ml-auto"><ThemeSwitch /></div>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {demo && <div className="mb-4 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">This is the DEMO website. All data is not real.</div>}
          <div className="card p-6 shadow-sm sm:p-8">{children}</div>
        </div>
      </div>
      <div className="relative hidden bg-[#111827] lg:block">
        {b.loginImageUrl ? (
          <img src={b.loginImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,var(--brand),transparent_55%),radial-gradient(circle_at_80%_80%,#0ea5e9,transparent_45%)] opacity-60" />
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-10 text-white">
          <div className="text-2xl font-semibold">{b.name}</div>
          <div className="mt-1 text-white/80">{b.slogan}</div>
        </div>
      </div>
    </div>
  );
}
