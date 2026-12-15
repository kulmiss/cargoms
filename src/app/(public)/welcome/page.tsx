import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { goTrack } from "../(pages)/track/actions";

// The public landing page. People who are not logged in see it at "/".
// Minimal and clean: one screen, tracking first, one small fun touch (the plane).
export async function generateMetadata() {
  const s = await getSettings();
  return { title: { absolute: `${s.branding.name}: send and track your items` }, description: s.branding.slogan };
}

export default async function Landing() {
  const [track, list] = await Promise.all([isOn("tracking"), isOn("public_branches")]);

  return (
    <div className="bg-white">
      <section className="mx-auto flex min-h-[calc(100svh-8.5rem)] max-w-2xl flex-col justify-center px-4 py-16 text-center">
        {/* The fun touch: a little plane flying from one city to the other */}
        <div aria-hidden className="mx-auto flex w-full max-w-xs items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-full bg-brand" />
          <div className="relative h-6 flex-1">
            <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-slate-200" />
            <span className="plane absolute top-1/2 -translate-y-1/2 text-xl">✈️</span>
          </div>
          <span className="h-3 w-3 shrink-0 rounded-full border-2 border-brand bg-white" />
        </div>

        <h1 className="mt-8 text-4xl font-black tracking-tight sm:text-6xl">
          Where is your <span className="text-brand">box</span>?
        </h1>
        <p className="mt-4 text-lg text-slate-500">Type the code from your receipt or SMS.</p>

        {track && (
          <form action={goTrack} role="search" className="mx-auto mt-8 flex w-full max-w-lg gap-2">
            <label htmlFor="home-code" className="sr-only">Tracking code</label>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="home-code"
                name="code"
                required
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="Code, like ADD-48213"
                className="h-14 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-12 pr-3 font-mono text-base uppercase outline-none transition placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10 sm:text-lg"
              />
            </div>
            <button className="h-14 shrink-0 rounded-2xl bg-brand px-6 font-bold text-white hover:bg-brand-600 active:scale-[.97]">Track</button>
          </form>
        )}

        {list && (
          <Link href="/branches" className="mx-auto mt-6 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-brand">
            Find a branch near you<ArrowRight className="h-4 w-4" />
          </Link>
        )}

        {/* How it works, in one quiet line */}
        <ol className="mx-auto mt-16 grid w-full max-w-lg grid-cols-3 gap-2 text-sm">
          {[
            ["🏪", "Bring it"],
            ["✈️", "We fly it"],
            ["🎉", "Pick it up"],
          ].map(([e, t], i) => (
            <li key={t} className="flex flex-col items-center gap-2">
              <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-50 text-2xl">{e}</span>
              <span className="font-semibold text-slate-700">
                <span className="text-slate-400">{i + 1}.</span> {t}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
