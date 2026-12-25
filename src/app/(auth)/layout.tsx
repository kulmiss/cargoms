import { getSettings } from "@/lib/settings";
import { staffMetadata } from "@/lib/staff-metadata";
import { decorationNow } from "@/lib/decorations";
import { ThemeSwitch } from "@/components/shell";
import { Greeting, WideDecoration } from "@/components/decoration";

export const dynamic = "force-dynamic";
export const generateMetadata = staffMetadata;

// The default mark: a simple box. Used when no logo picture is set.
function BoxMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.8 3.8 7.2v9.6l8.2 4.4 8.2-4.4V7.2z" />
      <path d="M3.8 7.2 12 11.6l8.2-4.4M12 11.6v9.6M7.9 5l8.2 4.4" />
    </svg>
  );
}

function Logo({ url, big }: { url?: string | null; big?: boolean }) {
  const size = big ? "h-16 w-16 rounded-2xl" : "h-9 w-9 rounded-[10px]";
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt="" className={`${size} object-contain`} />;
  return (
    <div className={`${size} grid place-items-center bg-brand text-white`}>
      <BoxMark className={big ? "h-9 w-9" : "h-5 w-5"} />
    </div>
  );
}

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  const b = s.branding;
  const event = decorationNow(s.decoration);
  const demo = process.env.DEMO_MODE === "true";
  return (
    <div id="staff-look" className="grid min-h-screen bg-white lg:grid-cols-2 dark:bg-slate-950">
      <div className="flex min-h-screen flex-col px-6 py-7 sm:px-12 sm:py-8">
        <header className="flex items-center gap-2.5">
          <Logo url={b.logoUrl} />
          <span className="text-[17px] font-semibold">{b.name}</span>
          <div className="ml-auto">
            <ThemeSwitch />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-start pb-12 pt-16 lg:justify-center lg:pt-12">
          {demo && (
            <div className="mb-6 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">
              This is the DEMO website. All data is not real.
            </div>
          )}
          {/* A phone has no picture side, so the greeting is here. */}
          {event && (
            <div className="mb-5 lg:hidden">
              <Greeting>{event.greeting}</Greeting>
            </div>
          )}
          {children}
        </main>
        <footer className="text-[13px] text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} {b.name} · Need help? Ask your branch manager.
        </footer>
      </div>
      <aside className="relative hidden overflow-hidden bg-brand-50 lg:flex lg:flex-col lg:justify-center lg:px-20 dark:bg-slate-900">
        {b.loginImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.loginImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div>
            <Logo url={b.logoUrl} big />
            {event && (
              <div className="mt-8 -mb-4">
                <Greeting>{event.greeting}</Greeting>
              </div>
            )}
            <h2 className="mt-8 max-w-md text-4xl font-semibold leading-tight tracking-tight">
              {b.slogan || "Cargo between branches, made simple."}
            </h2>
            <p className="mt-3 max-w-sm text-base text-slate-500 dark:text-slate-400">
              Receive, send and hand over boxes in one place.
            </p>
          </div>
        )}
        {event && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center [--deco-white:#0e7490]">
            <WideDecoration event={event.key} />
            {b.loginImageUrl && <Greeting>{event.greeting}</Greeting>}
          </div>
        )}
      </aside>
    </div>
  );
}
