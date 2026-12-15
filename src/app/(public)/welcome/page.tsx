import Link from "next/link";
import { ArrowRight, Bell, Building2, Check, ChevronDown, MapPin, PackageCheck, Phone, Plane, Quote, Search, ShieldCheck, Store } from "lucide-react";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { goTrack } from "../(pages)/track/actions";
import { LocationsMap } from "./locations-map";

// The public landing page. People who are not logged in see it at "/".
// It says what the company does, where we are, what customers say, and lets people track first.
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
      orderBy: [{ city: { name: "asc" } }, { name: "asc" }],
      select: { id: true, name: true, address: true, phone: true, lat: true, lng: true, city: { select: { name: true, country: { select: { name: true } } } } },
    }),
  ]);
  const b = s.branding;

  // Cities grouped by country, with their branches.
  const byCountry = new Map<string, Map<string, typeof branches>>();
  for (const x of branches) {
    const cities = byCountry.get(x.city.country.name) ?? new Map();
    cities.set(x.city.name, [...(cities.get(x.city.name) ?? []), x]);
    byCountry.set(x.city.country.name, cities);
  }
  const countries = [...byCountry.keys()].sort();
  const countryText = countries.length > 1 ? `${countries.slice(0, -1).join(", ")} and ${countries.at(-1)}` : countries[0];
  // Real reviews come from Settings. Until there are some, we show examples with a clear "Example" tag.
  const real = s.reviews.filter((r) => r.text?.trim());
  const isExample = real.length === 0;
  const reviews = isExample ? EXAMPLE_REVIEWS : real;

  const faqs: { q: string; a: string }[] = [
    { q: "How do I track my item?", a: "Type the code from your receipt or SMS in the box at the top of this page. You can also tap the link in our SMS, or scan the QR code on your box." },
    { q: "How much does it cost?", a: "The price depends on the weight and the cities. Our staff give you the price at the branch before you pay." },
    { q: "What do I need to pick up my item?", a: "Bring the code and your ID card. We give the item only to the right person." },
    ...(s.forbiddenItems.length ? [{ q: "What can I not send?", a: `For safety we do not carry: ${s.forbiddenItems.join(", ")}.` }] : []),
    ...(s.maxWeightKg ? [{ q: "How heavy can a box be?", a: `One box can be up to ${s.maxWeightKg} kg. You can send many boxes with one code.` }] : []),
    ...(s.notPickedUpDays ? [{ q: "How long do you keep my item?", a: `Please pick it up within ${s.notPickedUpDays} days after we send you the SMS that it is ready.` }] : []),
  ];

  return (
    <div className="bg-white">
      {/* 1. Hero: what we do, and tracking first */}
      <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:py-20 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            {countryText && (
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-medium text-slate-600 ring-1 ring-slate-200">
                <Plane className="h-4 w-4 text-brand" />Air cargo in {countryText}
              </div>
            )}
            <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight text-slate-900 sm:text-5xl">
              Send your items between cities. <span className="text-brand">Fast and safe.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg text-slate-600">
              {b.name} carries your parcels by plane from one branch to another. You can follow every step with your code.
            </p>

            {track && (
              <form action={goTrack} role="search" id="track" className="mt-8 max-w-lg rounded-2xl bg-white p-2 shadow-lg shadow-slate-900/5 ring-1 ring-slate-200">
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
                      className="h-13 h-[3.25rem] w-full rounded-xl bg-slate-50 pl-11 pr-3 font-mono text-base uppercase outline-none ring-brand/30 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:ring-2"
                    />
                  </div>
                  <button className="h-[3.25rem] shrink-0 rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-600">Track</button>
                </div>
              </form>
            )}
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              {["SMS at every step", "QR code on every box", "Safe pick up with ID"].map((t) => (
                <span key={t} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-emerald-600" />{t}</span>
              ))}
            </div>
          </div>

          {/* A small picture of the tracking page */}
          <div aria-hidden className="relative mx-auto hidden w-full max-w-sm lg:block">
            <div className="rounded-2xl bg-white p-5 shadow-xl shadow-slate-900/10 ring-1 ring-slate-200">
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
                    <span className={`grid h-6 w-6 place-items-center rounded-full text-white ${i === 0 ? "bg-brand ring-4 ring-brand/20" : "bg-emerald-500"}`}>
                      {i === 0 ? <span className="h-2 w-2 rounded-full bg-white" /> : <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span className="font-medium text-slate-700">{t}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="absolute -bottom-5 -left-6 flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-medium shadow-lg ring-1 ring-slate-200">
              <Bell className="h-4 w-4 text-brand" />SMS: Your item is ready
            </div>
          </div>
        </div>
      </section>

      {/* 2. What we do */}
      <section id="services" className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
        <SectionTitle kicker="What we do" title="Cargo by air, from branch to branch" text="We make sending your items simple, from the counter to the pick up." />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Plane, title: "Air cargo", text: "We fly your parcels between our cities, fast." },
            { icon: Building2, title: "Many branches", text: "Send from one branch. Pick up at another." },
            { icon: Bell, title: "Tracking and SMS", text: "Follow every step online. We send you an SMS." },
            { icon: ShieldCheck, title: "Safe pick up", text: "Every box is scanned. We check the ID at pick up." },
          ].map((x) => (
            <div key={x.title} className="rounded-2xl border border-slate-200 p-6">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand"><x.icon className="h-5 w-5" /></div>
              <h3 className="mt-4 font-semibold text-slate-900">{x.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{x.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. How it works */}
      <section className="bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle kicker="How it works" title="Three easy steps" />
          <ol className="mt-10 grid gap-6 sm:grid-cols-3">
            {[
              { icon: Store, title: "Bring your item", text: "Come to any branch. We check your item, give you the price and a receipt with your code." },
              { icon: Plane, title: "We fly it", text: "Your item goes by plane to the other city. We scan it at every step." },
              { icon: PackageCheck, title: "Pick it up", text: "We send an SMS when it is ready. Bring your code and ID card to the branch." },
            ].map((x, i) => (
              <li key={x.title} className="relative rounded-2xl bg-white p-6 ring-1 ring-slate-200">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>
                  <x.icon className="h-5 w-5 text-slate-400" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">{x.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{x.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Locations */}
      {branches.length > 0 && (
        <section id="locations" className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <SectionTitle kicker="Our locations" title="Find us near you" text={countryText ? `Branches in ${countryText}.` : undefined} />
          <div className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div className="self-start overflow-hidden rounded-2xl ring-1 ring-slate-200 lg:sticky lg:top-4">
              <LocationsMap branches={branches} />
            </div>
            <div className="space-y-5">
              {countries.map((c) => (
                <div key={c}>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{c}</div>
                  <ul className="mt-2 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
                    {[...byCountry.get(c)!.entries()].sort((a, z) => a[0].localeCompare(z[0])).map(([city, list]) => (
                      <li key={city} className="flex items-start gap-3 px-4 py-3">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                        <div className="min-w-0">
                          <div className="font-semibold">{city}</div>
                          <div className="truncate text-sm text-slate-500">{list.map((x) => x.name).join(" · ")}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {list && (
                <Link href="/branches" className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
                  See addresses and phone numbers<ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 5. What customers say */}
      {reviews.length > 0 && (
        <section className="bg-slate-50 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4">
            <SectionTitle kicker="Our customers" title="What people say" />
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.slice(0, 6).map((r, i) => (
                <figure key={i} className="flex flex-col rounded-2xl bg-white p-6 ring-1 ring-slate-200">
                  <div className="flex items-center justify-between">
                    <Quote className="h-6 w-6 text-brand/40" />
                    {isExample && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Example</span>}
                  </div>
                  <blockquote className="mt-3 flex-1 leading-relaxed text-slate-700">{r.text}</blockquote>
                  <figcaption className="mt-4 flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 font-semibold text-brand">{(r.name || "?").slice(0, 1).toUpperCase()}</span>
                    <span>
                      <span className="block font-semibold">{r.name}</span>
                      {r.city && <span className="block text-sm text-slate-500">{r.city}</span>}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. Questions */}
      <section id="questions" className="mx-auto max-w-3xl px-4 py-16 sm:py-20">
        <SectionTitle kicker="Questions" title="Good to know" />
        <div className="mt-10 divide-y divide-slate-200 rounded-2xl ring-1 ring-slate-200">
          {faqs.map((f) => (
            <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {f.q}
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 7. Last call to action */}
      <section className="px-4 pb-16 sm:pb-20">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 rounded-3xl bg-side px-6 py-12 text-center text-white sm:px-12 lg:flex-row lg:text-left">
          <div className="flex-1">
            <h2 className="text-2xl font-bold sm:text-3xl">Ready to send something?</h2>
            <p className="mt-2 text-slate-300">Come to the nearest branch. We will help you.</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            {list && <Link href="/branches" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand px-6 font-semibold text-white hover:bg-brand-600"><MapPin className="h-5 w-5" />Find a branch</Link>}
            {track && <Link href="/track" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 font-semibold text-white ring-1 ring-white/30 hover:bg-white/10"><Search className="h-5 w-5" />Track an item</Link>}
          </div>
        </div>
      </section>
    </div>
  );
}

// Shown only until the owner adds real customer words in Settings. Each card is tagged "Example".
const EXAMPLE_REVIEWS = [
  { name: "Selam", city: "Addis Ababa", text: "I sent a box to my sister. I got an SMS when it was ready, and the tracking page showed every step." },
  { name: "Daniel", city: "Nairobi", text: "The staff were kind and fast. I picked up my item with my code and ID card. Easy." },
  { name: "Hodan", city: "Mogadishu", text: "I like that every box has a QR code. I always know where my items are." },
];

function SectionTitle({ kicker, title, text }: { kicker: string; title: string; text?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <div className="text-sm font-semibold uppercase tracking-wider text-brand">{kicker}</div>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-slate-600">{text}</p>}
    </div>
  );
}
