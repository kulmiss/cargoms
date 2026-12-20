import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  ChevronDown,
  MapPin,
  PackageCheck,
  Plane,
  Quote,
  Search,
  ShieldCheck,
  Store,
} from "lucide-react";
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
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        lat: true,
        lng: true,
        city: { select: { name: true, country: { select: { name: true } } } },
      },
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
  const countryText =
    countries.length > 1 ? `${countries.slice(0, -1).join(", ")} and ${countries.at(-1)}` : countries[0];
  // Real reviews come from Settings. Until there are some, we show examples with a clear "Example" tag.
  const real = s.reviews.filter((r) => r.text?.trim());
  const isExample = real.length === 0;
  const reviews = isExample ? EXAMPLE_REVIEWS : real;

  const faqs: { q: string; a: string }[] = [
    {
      q: "How do I track my item?",
      a: "Type the code from your receipt or SMS in the box at the top of this page. You can also tap the link in our SMS, or scan the QR code on your box.",
    },
    {
      q: "How much does it cost?",
      a: "The price depends on the weight and the cities. Our staff give you the price at the branch before you pay.",
    },
    {
      q: "What do I need to pick up my item?",
      a: "Bring the code and your ID card. We give the item only to the right person.",
    },
    ...(s.forbiddenItems.length
      ? [{ q: "What can I not send?", a: `For safety we do not carry: ${s.forbiddenItems.join(", ")}.` }]
      : []),
    ...(s.maxWeightKg
      ? [
          {
            q: "How heavy can a box be?",
            a: `One box can be up to ${s.maxWeightKg} kg. You can send many boxes with one code.`,
          },
        ]
      : []),
    ...(s.notPickedUpDays
      ? [
          {
            q: "How long do you keep my item?",
            a: `Please pick it up within ${s.notPickedUpDays} days after we send you the SMS that it is ready.`,
          },
        ]
      : []),
  ];

  return (
    <div className="bg-white">
      {/* 1. Hero: a color band, big words, and the tracking box in the middle */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand via-brand-600 to-side text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]"
        />
        <div className="relative mx-auto max-w-4xl px-4 py-16 text-center sm:py-24">
          {countryText && (
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium ring-1 ring-white/20">
              <Plane className="h-4 w-4" />
              Air cargo in {countryText}
            </div>
          )}
          <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
            Fast. Safe. From city to city.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-lg text-white/80">
            Send, track and pick up your items with {b.name}. We fly them for you.
          </p>

          {track && (
            <form
              action={goTrack}
              role="search"
              id="track"
              className="mx-auto mt-8 flex max-w-2xl gap-2 rounded-2xl bg-white p-2 shadow-2xl shadow-black/20"
            >
              <label htmlFor="home-code" className="sr-only">
                Tracking code
              </label>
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
                  className="h-14 w-full rounded-xl pl-11 pr-3 font-mono text-base uppercase text-slate-900 outline-none placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 sm:text-lg"
                />
              </div>
              <button className="h-14 shrink-0 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-600 sm:px-8">
                Track
              </button>
            </form>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-white/85">
            {["SMS at every step", "QR code on every box", "Safe pick up with ID"].map((t) => (
              <span key={t} className="flex items-center gap-1.5">
                <Check className="h-4 w-4" />
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Why choose us: cards with a color picture area and an icon badge */}
      <section id="services" className="bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle
            title={`Why choose ${b.name}?`}
            text="Simple, fast and safe, from the counter to the pick up."
          />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Plane,
                tone: "from-sky-400 to-blue-600",
                title: "Fast by air",
                text: "We fly your parcels between our cities.",
              },
              {
                icon: Bell,
                tone: "from-violet-400 to-indigo-600",
                title: "SMS at every step",
                text: "We tell you when your item is saved and when it is ready.",
              },
              {
                icon: ShieldCheck,
                tone: "from-emerald-400 to-teal-600",
                title: "Safe and checked",
                text: "Every box has a QR code. We check the ID at pick up.",
              },
              {
                icon: Building2,
                tone: "from-amber-400 to-orange-600",
                title: "Many branches",
                text: "Send from one branch. Pick up at another.",
              },
            ].map((x) => (
              <div
                key={x.title}
                className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className={`relative grid h-24 place-items-center bg-gradient-to-br sm:h-32 ${x.tone}`}>
                  <x.icon className="h-14 w-14 text-white/90" strokeWidth={1.5} />
                  <span className="absolute -bottom-5 left-5 grid h-10 w-10 place-items-center rounded-xl bg-white text-brand shadow-md ring-1 ring-slate-200">
                    <x.icon className="h-5 w-5" />
                  </span>
                </div>
                <div className="p-5 pt-8">
                  <h3 className="font-semibold">{x.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{x.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. How it works: four steps in a row */}
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle title="How it works" text="Four simple steps." />
          <ol className="relative mt-12 grid grid-cols-2 gap-y-10 lg:grid-cols-4">
            <div
              aria-hidden
              className="absolute left-[12.5%] right-[12.5%] top-10 hidden border-t-2 border-dashed border-slate-200 lg:block"
            />
            {[
              { icon: Store, title: "Bring it", text: "Come to any branch. Get a receipt with your code." },
              { icon: Plane, title: "We fly it", text: "Your item goes by plane to the other city." },
              { icon: Search, title: "Track it", text: "Follow every step with your code or our SMS." },
              { icon: PackageCheck, title: "Pick it up", text: "Bring your code and ID card to the branch." },
            ].map((x, i) => (
              <li key={x.title} className="relative px-3 text-center">
                <div className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-white shadow-md ring-1 ring-slate-200">
                  <x.icon className="h-8 w-8 text-brand" />
                  <span className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full bg-brand text-xs font-bold text-white ring-4 ring-white">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-4 font-semibold">{x.title}</h3>
                <p className="mx-auto mt-1 max-w-[14rem] text-sm text-slate-600">{x.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Locations */}
      {branches.length > 0 && (
        <section id="locations" className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <SectionTitle
            kicker="Our locations"
            title="Find us near you"
            text={countryText ? `Branches in ${countryText}.` : undefined}
          />
          <div className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div className="self-start overflow-hidden rounded-2xl ring-1 ring-slate-200 lg:sticky lg:top-4">
              <LocationsMap branches={branches} />
            </div>
            <div className="space-y-5">
              {countries.map((c) => (
                <div key={c}>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c}</div>
                  <ul className="mt-2 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
                    {[...byCountry.get(c)!.entries()]
                      .sort((a, z) => a[0].localeCompare(z[0]))
                      .map(([city, list]) => (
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
                <Link
                  href="/branches"
                  className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                >
                  See addresses and phone numbers
                  <ArrowRight className="h-4 w-4" />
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
                    {isExample && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        Example
                      </span>
                    )}
                  </div>
                  <blockquote className="mt-3 flex-1 leading-relaxed text-slate-700">{r.text}</blockquote>
                  <figcaption className="mt-4 flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 font-semibold text-brand dark:bg-slate-800">
                      {(r.name || "?").slice(0, 1).toUpperCase()}
                    </span>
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

      {/* 7. Last call to action: a color band like the top */}
      <section className="bg-gradient-to-br from-brand via-brand-600 to-side px-4 py-16 text-center text-white">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Ready to send your package?</h2>
        <p className="mt-3 text-white/80">Visit your nearest branch. We will help you.</p>
        <div className="mx-auto mt-8 flex max-w-md flex-col justify-center gap-3 sm:flex-row">
          {list && (
            <Link
              href="/branches"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 font-semibold text-brand hover:bg-slate-100"
            >
              <MapPin className="h-5 w-5" />
              Find a branch
            </Link>
          )}
          {track && (
            <Link
              href="/track"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold text-white ring-2 ring-white/50 hover:bg-white/10"
            >
              <Search className="h-5 w-5" />
              Track an item
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

// Shown only until the owner adds real customer words in Settings. Each card is tagged "Example".
const EXAMPLE_REVIEWS = [
  {
    name: "Selam",
    city: "Addis Ababa",
    text: "I sent a box to my sister. I got an SMS when it was ready, and the tracking page showed every step.",
  },
  {
    name: "Daniel",
    city: "Nairobi",
    text: "The staff were kind and fast. I picked up my item with my code and ID card. Easy.",
  },
  { name: "Hodan", city: "Mogadishu", text: "I like that every box has a QR code. I always know where my items are." },
];

function SectionTitle({ kicker, title, text }: { kicker?: string; title: string; text?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {kicker && <div className="text-sm font-semibold uppercase tracking-wider text-brand">{kicker}</div>}
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-slate-600">{text}</p>}
    </div>
  );
}
