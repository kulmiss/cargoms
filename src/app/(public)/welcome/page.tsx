import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { goTrack } from "../(pages)/track/actions";

// The public landing page. People who are not logged in see it at "/".
// Style: bright and fun, but light and clean. Tracking comes first.
export async function generateMetadata() {
  const s = await getSettings();
  return { title: { absolute: `${s.branding.name}: send and track your items` }, description: s.branding.slogan };
}

// A small "sticker" look: white, dark border, hard shadow.
const STICKER = "border-2 border-slate-900 bg-white shadow-[3px_3px_0_#0f172a]";

export default async function Landing() {
  const [track, list, cities] = await Promise.all([
    isOn("tracking"),
    isOn("public_branches"),
    db.city.findMany({ where: { active: true, branches: { some: { active: true } } }, select: { name: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="overflow-hidden bg-amber-50/60">
      {/* 1. Hero: tracking first */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -right-24 top-10 h-[28rem] w-[28rem] rounded-full bg-blue-200/70 blur-2xl" />
        <div aria-hidden className="pointer-events-none absolute right-72 top-80 hidden h-48 w-48 rounded-full bg-yellow-200 blur-xl lg:block" />

        <div className="relative mx-auto grid max-w-5xl items-center gap-12 px-4 pb-16 pt-10 sm:pt-16 lg:grid-cols-[1.15fr_.85fr]">
          <div>
            <h1 className="text-5xl font-black leading-[1.02] tracking-tight sm:text-6xl">
              Your box{" "}
              <span className="bg-[linear-gradient(transparent_62%,#fde047_62%)]">flies</span>.
              <br />
              <span className="text-brand">You smile.</span>{" "}
              <span aria-hidden className="inline-block whitespace-nowrap text-[0.8em]">📦<span className="fly inline-block">✈️</span></span>
            </h1>
            <p className="mt-5 max-w-md text-lg text-slate-600">Bring it to a branch. We fly it. You pick it up. Track it any time with your code.</p>

            {track && (
              <form action={goTrack} role="search" className="mt-8 max-w-lg rounded-2xl bg-white p-2 shadow-[0_20px_50px_-15px_rgba(15,23,42,.35)]">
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
                      className="h-14 w-full rounded-xl bg-slate-100 pl-11 pr-3 font-mono text-base uppercase outline-none ring-brand/30 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:ring-2 sm:text-lg"
                    />
                  </div>
                  <button className="h-14 shrink-0 rounded-xl bg-brand px-6 font-bold text-white hover:bg-brand-600 active:scale-[.97]">Track</button>
                </div>
              </form>
            )}

            <div className="mt-6 flex flex-wrap gap-2.5">
              {["⚡ SMS at every step", "📱 No app needed", "🔒 Safe pick up"].map((t) => (
                <span key={t} className={`rounded-full px-3.5 py-1.5 text-sm font-bold ${STICKER}`}>{t}</span>
              ))}
            </div>
          </div>

          {/* Floating status cards: a small taste of the tracking page */}
          <div aria-hidden className="relative mx-auto h-72 w-full max-w-sm sm:h-80">
            <StatusCard className="left-6 top-0" tilt="-4deg" delay="0s" emoji="✅" bg="bg-emerald-100" title="Ready to pick up!" sub="ADD-48213 · Bole" />
            <StatusCard className="right-0 top-28" tilt="3deg" delay="-2s" emoji="✈️" bg="bg-blue-100" title="Given to the airline" sub="On the way" />
            <StatusCard className="left-0 top-56" tilt="-2deg" delay="-4s" emoji="📦" bg="bg-amber-100" title="Saved at the branch" sub="We have your item" />
          </div>
        </div>
      </section>

      {/* 2. How it works */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-5xl px-4">
          <h2 className="text-center text-3xl font-black tracking-tight sm:text-4xl">How it works</h2>
          <p className="mt-2 text-center text-slate-500">Three easy steps. That is all.</p>
          <div className="relative mt-10 grid gap-5 sm:grid-cols-3">
            <div aria-hidden className="absolute left-[16%] right-[16%] top-10 hidden border-t-2 border-dashed border-slate-300 sm:block" />
            {[
              { emoji: "🏪", bg: "bg-blue-100", title: "Bring it", text: "Come to a branch. We save your item and give you a receipt with a code." },
              { emoji: "✈️", bg: "bg-yellow-100", title: "We fly it", text: "Your item goes by plane. We scan it at every step, so you always know." },
              { emoji: "🎉", bg: "bg-emerald-100", title: "Pick it up", text: "We send an SMS when it is ready. Bring the code and your ID card." },
            ].map((x, i) => (
              <div key={x.title} className="relative text-center">
                <div className={`mx-auto grid h-20 w-20 place-items-center rounded-3xl text-4xl ${x.bg} ring-8 ring-white`}>{x.emoji}</div>
                <div className="mt-4 text-xs font-black uppercase tracking-widest text-brand">Step {i + 1}</div>
                <h3 className="mt-1 text-xl font-black">{x.title}</h3>
                <p className="mx-auto mt-1 max-w-xs text-slate-600">{x.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Track on your phone */}
      <section className="py-16">
        <div className="mx-auto grid max-w-5xl items-center gap-12 px-4 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <PhonePreview />
          </div>
          <div className="order-1 lg:order-2">
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Always know where your box is</h2>
            <ul className="mt-6 space-y-4">
              {[
                ["💬", "We send you an SMS", "When your item is saved, and when it is ready."],
                ["🔗", "Tap the link", "It opens your item. No app, no account."],
                ["🏷️", "Each box has a QR code", "Scan it with your phone to see that box."],
                ["📞", "Call or find the branch", "One tap to call. One tap to open the map."],
              ].map(([e, t, d]) => (
                <li key={t} className="flex gap-4">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-xl ${STICKER}`}>{e}</span>
                  <div>
                    <div className="font-bold">{t}</div>
                    <div className="text-slate-600">{d}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 4. Where we go */}
      {cities.length > 0 && (
        <section className="bg-white py-16">
          <div className="mx-auto max-w-5xl px-4 text-center">
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Where we go</h2>
            <p className="mt-2 text-slate-500">Send and pick up in these cities.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {cities.map((c, i) => (
                <span key={c.name} className={`rounded-full px-4 py-2 font-bold ${STICKER}`} style={{ transform: `rotate(${[-2, 1.5, -1, 2, -1.5][i % 5]}deg)` }}>
                  📍 {c.name}
                </span>
              ))}
            </div>
            {list && (
              <Link href="/branches" className="mt-8 inline-flex items-center gap-1 font-bold text-brand hover:underline">
                See all branches<ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </section>
      )}

      {/* 5. Last call to action */}
      <section className="px-4 py-16">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-brand px-6 py-12 text-center text-white">
          <div aria-hidden className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 rounded-full bg-yellow-300/90 sm:-left-10 sm:-top-10 sm:h-40 sm:w-40" />
          <div aria-hidden className="pointer-events-none absolute -bottom-16 -right-10 h-52 w-52 rounded-full bg-white/10" />
          <div aria-hidden className="relative text-5xl">📦</div>
          <h2 className="relative mt-3 text-3xl font-black tracking-tight sm:text-4xl">Got a code?</h2>
          <p className="relative mt-2 text-lg text-white/85">Let us find your box right now.</p>
          <div className="relative mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            {track && (
              <Link href="/track" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border-2 border-slate-900 bg-yellow-300 px-6 font-black text-slate-900 shadow-[3px_3px_0_#0f172a] hover:bg-yellow-200">
                <Search className="h-5 w-5" />Track my box
              </Link>
            )}
            {list && (
              <Link href="/branches" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 font-bold text-white ring-2 ring-white/50 hover:bg-white/10">
                Find a branch
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function StatusCard({ className, tilt, delay, emoji, bg, title, sub }: { className: string; tilt: string; delay: string; emoji: string; bg: string; title: string; sub: string }) {
  return (
    <div className={`float absolute flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,.25)] ${className}`} style={{ ["--tilt" as string]: tilt, animationDelay: delay }}>
      <span className={`grid h-11 w-11 place-items-center rounded-xl text-2xl ${bg}`}>{emoji}</span>
      <div>
        <div className="font-bold">{title}</div>
        <div className="text-sm text-slate-500">{sub}</div>
      </div>
    </div>
  );
}

// A drawing of a phone with the tracking page and an SMS on top.
function PhonePreview() {
  return (
    <div aria-hidden className="relative mx-auto w-64">
      <div className="rounded-[2.5rem] border-[10px] border-slate-900 bg-slate-50 p-3 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-slate-300" />
        <div className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
          <div className="font-mono text-[10px] font-bold text-emerald-900/60">ADD-48213</div>
          <div className="text-lg font-black text-emerald-900">Ready to pick up</div>
        </div>
        <div className="mt-3 space-y-2.5 rounded-2xl bg-white p-3 text-xs ring-1 ring-slate-200">
          {["Ready to pick up", "Arrived in the city", "Given to the airline", "Saved at the branch"].map((t, i) => (
            <div key={t} className="flex items-center gap-2">
              <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] text-white ${i === 0 ? "bg-brand ring-4 ring-brand/20" : "bg-emerald-500"}`}>{i === 0 ? "●" : "✓"}</span>
              <span className="font-semibold">{t}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs font-bold">
          <span className="rounded-xl bg-brand py-2 text-white">📞 Call</span>
          <span className="rounded-xl bg-white py-2 ring-1 ring-slate-200">🗺️ Map</span>
        </div>
      </div>
      <div className="float absolute -right-6 -top-8 max-w-[11rem] sm:-right-24 rounded-2xl rounded-tr-sm bg-white p-3 text-xs shadow-xl ring-1 ring-slate-200" style={{ ["--tilt" as string]: "3deg" }}>
        <div className="font-bold text-brand">💬 SMS</div>
        Your item ADD-48213 is ready. Come to Bole with this code and your ID.
      </div>
    </div>
  );
}
