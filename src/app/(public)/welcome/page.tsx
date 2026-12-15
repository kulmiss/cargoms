import Link from "next/link";
import { ArrowRight, Bell, Building2, Check, MapPin, PackagePlus, Plane, QrCode, Search, ShieldCheck, Store, Smartphone } from "lucide-react";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { goTrack } from "../(pages)/track/actions";

// The public landing page. People who are not logged in see it at "/".
export async function generateMetadata() {
  const s = await getSettings();
  return { title: { absolute: `${s.branding.name}: send and track your items` }, description: s.branding.slogan };
}

export default async function Landing() {
  const [s, track, list, branches] = await Promise.all([
    getSettings(),
    isOn("tracking"),
    isOn("public_branches"),
    db.branch.findMany({
      where: { active: true, city: { active: true } },
      select: { city: { select: { id: true, name: true, country: { select: { id: true, name: true } } } } },
    }),
  ]);
  const b = s.branding;

  // Cities we serve, grouped by country.
  const byCountry = new Map<string, Set<string>>();
  for (const x of branches) {
    const c = x.city.country.name;
    byCountry.set(c, (byCountry.get(c) ?? new Set()).add(x.city.name));
  }
  const countries = [...byCountry.entries()].sort((a, z) => a[0].localeCompare(z[0])).map(([c, set]) => [c, [...set].sort()] as const);
  const cityCount = countries.reduce((n, [, l]) => n + l.length, 0);
  const stats = [
    { n: branches.length, label: branches.length === 1 ? "branch" : "branches" },
    { n: cityCount, label: cityCount === 1 ? "city" : "cities" },
    { n: countries.length, label: countries.length === 1 ? "country" : "countries" },
  ].filter((x) => x.n > 0);

  return (
    <div>
      {/* 1. Hero: tracking first, like the big cargo companies */}
      <section className="relative overflow-hidden bg-side text-white">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:40px_40px]" />
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-brand opacity-40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-brand opacity-20 blur-3xl" />

        <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-4 pb-24 pt-12 sm:pt-16 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200 ring-1 ring-white/15">
              <Plane className="h-3.5 w-3.5" />
              {cityCount > 1 ? `Air cargo between ${cityCount} cities` : b.slogan}
            </div>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Send your items.<br />
              <span className="text-brand-100">Track every step.</span>
            </h1>
            <p className="mt-4 max-w-md text-lg text-slate-300">Bring your item to a branch. We fly it. You pick it up in the other city. Easy.</p>

            {track && (
              <form action={goTrack} role="search" className="mt-8 rounded-2xl bg-white p-2 shadow-2xl shadow-black/30">
                <label htmlFor="home-code" className="sr-only">Tracking code</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      id="home-code"
                      name="code"
                      required
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      enterKeyHint="search"
                      placeholder="Code, like ADD-48213"
                      className="h-14 w-full rounded-xl bg-slate-50 pl-11 pr-3 font-mono text-base uppercase text-slate-900 outline-none ring-brand/30 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:ring-2 sm:text-lg"
                    />
                  </div>
                  <button className="h-14 shrink-0 rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-600 active:scale-[.98]">Track</button>
                </div>
              </form>
            )}
            {track && <p className="mt-3 text-sm text-slate-400">The code is on your receipt and in our SMS.</p>}
          </div>

          {/* A small picture of the tracking page (only on big screens) */}
          <div aria-hidden className="relative hidden lg:block">
            <div className="rotate-2 rounded-2xl bg-white p-5 text-slate-900 shadow-2xl shadow-black/40">
              <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-600 text-white"><Store className="h-5 w-5" /></div>
                <div>
                  <div className="font-mono text-xs font-semibold text-emerald-900/70">ADD-48213</div>
                  <div className="font-bold text-emerald-900">Ready to pick up</div>
                </div>
              </div>
              <ol className="mt-4 space-y-3 text-sm">
                {["Ready to pick up", "Arrived in the city", "Given to the airline", "Saved at the branch"].map((t, i) => (
                  <li key={t} className="flex items-center gap-3">
                    <span className={`grid h-6 w-6 place-items-center rounded-full ${i === 0 ? "bg-brand text-white ring-4 ring-brand/20" : "bg-emerald-500 text-white"}`}>
                      {i === 0 ? <span className="h-2 w-2 rounded-full bg-white" /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span className="font-medium">{t}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="absolute -bottom-6 -left-6 flex -rotate-3 items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-xl">
              <Bell className="h-4 w-4 text-brand" />SMS: Your item is ready
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick actions, on top of the hero edge */}
      <section className="relative z-10 mx-auto -mt-12 max-w-5xl px-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {track && <QuickCard href="/track" icon={Search} title="Track an item" text="See where your item is now." />}
          {list && <QuickCard href="/branches" icon={MapPin} title="Find a branch" text="Address, phone and map." />}
          <QuickCard href={list ? "/branches" : "/track"} icon={PackagePlus} title="Send an item" text="Bring it to any branch. We give the price there." />
        </div>
      </section>

      {/* 3. Numbers */}
      {stats.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pt-12">
          <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-2xl border border-slate-200 bg-white py-6 text-center">
            {stats.map((x) => (
              <div key={x.label}>
                <div className="text-3xl font-bold text-brand sm:text-4xl">{x.n}</div>
                <div className="mt-1 text-sm text-slate-500">{x.label}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. How it works */}
      <section className="mx-auto max-w-5xl px-4 pt-16">
        <h2 className="text-center text-2xl font-bold sm:text-3xl">How it works</h2>
        <p className="mt-2 text-center text-slate-500">Three easy steps.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            { icon: Building2, title: "Bring your item", text: "Come to a branch. We check your item and save it. You get a receipt with a code." },
            { icon: Plane, title: "We fly it", text: "Your item goes by plane to the other city. We scan it at every step." },
            { icon: Store, title: "Pick it up", text: "We send an SMS when it is ready. Bring the code and your ID card." },
          ].map((x, i) => (
            <div key={x.title} className="relative rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand"><x.icon className="h-5 w-5" /></div>
                <span className="text-sm font-semibold text-slate-400">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{x.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{x.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Why us */}
      <section className="mx-auto max-w-5xl px-4 pt-16">
        <h2 className="text-center text-2xl font-bold sm:text-3xl">Why send with us</h2>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[
            { icon: Smartphone, title: "Track on your phone", text: "Open the link in your SMS. No app needed." },
            { icon: Bell, title: "SMS at each step", text: "We tell you when your item moves and when it is ready." },
            { icon: QrCode, title: "Every box is scanned", text: "Each box has its own QR code. Nothing gets lost." },
            { icon: ShieldCheck, title: "Safe pick up", text: "Only the person with the code and ID card can take it." },
          ].map((x) => (
            <div key={x.title} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 sm:p-5">
              <x.icon className="h-6 w-6 text-brand" />
              <h3 className="mt-3 font-semibold">{x.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{x.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Where we go */}
      {countries.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pt-16">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">Where we go</h2>
          <p className="mt-2 text-center text-slate-500">Send and pick up in these cities.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {countries.map(([country, cities]) => (
              <div key={country} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="text-sm font-semibold text-slate-500">{country}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {cities.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium">
                      <MapPin className="h-3.5 w-3.5 text-brand" />{c}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {list && (
            <div className="mt-4 text-center">
              <Link href="/branches" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">See all branches<ArrowRight className="h-4 w-4" /></Link>
            </div>
          )}
        </section>
      )}

      {/* 7. Last call to action */}
      <section className="mx-auto max-w-5xl px-4 py-16">
        <div className="relative overflow-hidden rounded-3xl bg-brand px-6 py-10 text-center text-white sm:px-12">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
          <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-white/10" />
          <h2 className="relative text-2xl font-bold sm:text-3xl">Have a code?</h2>
          <p className="relative mt-2 text-white/80">See where your item is right now.</p>
          <div className="relative mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            {track && <Link href="/track" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 font-semibold text-brand hover:bg-slate-100"><Search className="h-5 w-5" />Track my item</Link>}
            {list && <Link href="/branches" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 font-semibold text-white ring-1 ring-white/40 hover:bg-white/10"><MapPin className="h-5 w-5" />Find a branch</Link>}
          </div>
        </div>
      </section>
    </div>
  );
}

function QuickCard({ href, icon: Icon, title, text }: { href: string; icon: typeof Search; title: string; text: string }) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-lg shadow-slate-900/5 ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-xl">
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand"><Icon className="h-6 w-6" /></div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{title}</div>
        <div className="text-sm text-slate-500">{text}</div>
      </div>
      <ArrowRight className="h-5 w-5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand" />
    </Link>
  );
}
