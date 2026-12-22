import { ipFrom } from "@/lib/https";
import { headers } from "next/headers";
import {
  Check,
  MapPin,
  Phone,
  Package,
  ArrowRight,
  Navigation,
  IdCard,
  SearchX,
  ShieldQuestion,
  Warehouse,
  Layers,
  Plane,
  PlaneLanding,
  Store,
  PackageCheck,
  XCircle,
  Undo2,
} from "lucide-react";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { formatDate } from "@/lib/dates";
import { publicTrack } from "@/modules/tracking/service";
import { needsCaptcha, addWrong, clearWrong, newCaptcha, checkCaptcha, mustWait } from "@/modules/tracking/guard";
import { TrackSearch, TrackingOff } from "../../track/search-bar";
import { mapLink } from "../../../map-link";

export const metadata = { title: "Track your item", robots: { index: false } };

type Look = { title: string; text: string; icon: typeof Check };
const TONE = {
  blue: "bg-blue-50 text-blue-900 ring-blue-200",
  green: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  violet: "bg-violet-50 text-violet-900 ring-violet-200",
  red: "bg-red-50 text-red-900 ring-red-200",
};
const ICON_BG = { blue: "bg-blue-600", green: "bg-emerald-600", violet: "bg-violet-600", red: "bg-red-600" };

function look(status: string, city: string): Look & { color: keyof typeof TONE } {
  switch (status) {
    case "SAVED":
      return {
        title: "Saved at the branch",
        text: "We have your item. It will go on a flight soon.",
        icon: Warehouse,
        color: "blue",
      };
    case "IN_BATCH":
      return {
        title: "Waiting for the flight",
        text: "Your item is packed and waits for the flight.",
        icon: Layers,
        color: "blue",
      };
    case "AT_AIRPORT":
      return {
        title: "At the airport",
        text: "Your item is with the airline. It is on the way.",
        icon: Plane,
        color: "blue",
      };
    case "ARRIVED":
      return {
        title: `Arrived in ${city}`,
        text: "Your item is going to the pickup branch now.",
        icon: PlaneLanding,
        color: "blue",
      };
    case "READY":
      return {
        title: "Ready to pick up",
        text: "Come to the branch with this code and your ID card.",
        icon: Store,
        color: "green",
      };
    case "PICKED_UP":
      return { title: "Picked up", text: "This item was picked up. Thank you!", icon: PackageCheck, color: "violet" };
    case "CANCELLED":
      return {
        title: "Cancelled",
        text: "This item was cancelled. Please call the branch.",
        icon: XCircle,
        color: "red",
      };
    default:
      return { title: "Returned", text: "This item was sent back. Please call the branch.", icon: Undo2, color: "red" };
  }
}

export default async function TrackCode({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ ct?: string; ca?: string; b?: string }>;
}) {
  if (!(await isOn("tracking"))) return <TrackingOff />;
  const { code: raw } = await params;
  const sp = await searchParams;
  // A broken address (like %E0%A4) must not crash the page: then use the text as it is.
  let code = raw;
  try {
    code = decodeURIComponent(raw);
  } catch {}
  code = code.toUpperCase().slice(0, 40);
  const h = await headers();
  const ip = ipFrom((n) => h.get(n)) || "local";

  if (await mustWait(ip)) {
    return (
      <div>
        <TrackSearch code={code} />
        <div className="card mx-auto mt-3 max-w-sm p-6 text-center">
          <ShieldQuestion className="mx-auto h-10 w-10 text-brand" />
          <h1 className="mt-3 text-lg font-semibold">Please wait 15 minutes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Too many wrong tries. This keeps our customers safe. Please try again later.
          </p>
        </div>
      </div>
    );
  }

  if (await needsCaptcha(ip)) {
    if (await checkCaptcha(sp.ct, sp.ca, ip)) await clearWrong(ip);
    else {
      const c = newCaptcha();
      return (
        <div>
          <TrackSearch code={code} />
          <div className="card mx-auto mt-3 max-w-sm p-6 text-center">
            <ShieldQuestion className="mx-auto h-10 w-10 text-brand" />
            <h1 className="mt-3 text-lg font-semibold">Please answer this first</h1>
            <p className="mt-1 text-sm text-slate-500">Many wrong codes were typed. This keeps our customers safe.</p>
            <form className="mt-4 space-y-3" method="get">
              <div className="text-3xl font-bold">{c.question} = ?</div>
              <input type="hidden" name="ct" value={c.token} />
              {sp.b && <input type="hidden" name="b" value={sp.b} />}
              <input
                name="ca"
                inputMode="numeric"
                required
                autoFocus
                aria-label="Your answer"
                className="input h-12 text-center text-lg"
              />
              <button className="h-12 w-full rounded-xl bg-brand font-semibold text-white hover:bg-brand-600">
                Continue
              </button>
              {sp.ca && <p className="text-sm text-red-600">Wrong answer. Try again.</p>}
            </form>
          </div>
        </div>
      );
    }
  }

  const t = await publicTrack(code);
  if (!t) {
    await addWrong(ip);
    return (
      <div>
        <TrackSearch code={code} />
        <div className="card mt-3 px-6 py-10 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-600">
            <SearchX className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-semibold">We can not find this code</h1>
          <p className="mx-auto mt-1 max-w-sm text-slate-500">
            Please check <span className="font-mono font-semibold text-slate-700">{code}</span> on your receipt. Fix it
            in the box above and press Track.
          </p>
        </div>
      </div>
    );
  }

  const s = await getSettings();
  const fmt = (d: Date | null) => (d ? formatDate(d, { timeZone: t.timeZone, calendar: s.calendar, time: true }) : "");
  const done = t.status === "CANCELLED" || t.status === "RETURNED";
  const lastIdx = t.steps.reduce((m, x, i) => (x.at ? i : m), 0);
  const allDone = t.status === "PICKED_UP";
  const L = look(t.status, t.to.city);
  const boxNo = Number(sp.b);
  const showBox = Number.isInteger(boxNo) && boxNo >= 1 && boxNo <= t.boxes && t.boxes > 1;
  const phone = t.to.phone?.replace(/\s/g, "");
  const mapUrl = mapLink({ lat: t.to.lat, lng: t.to.lng, address: t.to.address, name: t.to.branch, city: t.to.city });

  return (
    <div className="space-y-3">
      <TrackSearch code={t.code} />

      {/* Status: the most important part, at the top */}
      <section className={`rounded-2xl p-5 ring-1 ${TONE[L.color]}`}>
        <div className="flex items-start gap-4">
          <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-white ${ICON_BG[L.color]}`}>
            <L.icon className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="font-mono text-sm font-semibold tracking-wider opacity-70">{t.code}</div>
            <h1 className="text-2xl font-bold leading-tight">{L.title}</h1>
            <p className="mt-1 text-sm opacity-80">
              {t.backCode ? `Your item goes back to ${t.from.branch}, ${t.from.city}. It has a new code.` : L.text}
            </p>
            {t.backCode && (
              <a
                href={`/t/${t.backCode}`}
                className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-red-600 px-4 font-semibold text-white hover:bg-red-700"
              >
                Track {t.backCode}
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-current/10 pt-3 text-sm">
          <span className="flex items-center gap-1.5 font-medium">
            {t.from.city}
            <ArrowRight className="h-4 w-4 opacity-50" />
            {t.to.city}
          </span>
          <span className="flex items-center gap-1.5 opacity-80">
            <Package className="h-4 w-4" />
            {t.boxes === 1 ? "1 box" : `${t.boxes} boxes`}
          </span>
          {showBox && (
            <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-semibold">
              This is box {boxNo} of {t.boxes}
            </span>
          )}
        </div>
      </section>

      {/* Steps */}
      {!done && (
        <section className="card p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-500">Steps</h2>
          <ol>
            {/* Newest step on top, first step at the bottom */}
            {t.steps
              .map((x, i) => ({ x, i }))
              .reverse()
              .map(({ x, i }) => {
                const isDone = allDone || i < lastIdx;
                const isNow = !allDone && i === lastIdx;
                const last = i === 0;
                return (
                  <li key={x.key} className="relative flex gap-4 pb-5 last:pb-0">
                    {!last && (
                      <span
                        className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 ${i <= lastIdx || allDone ? "bg-emerald-500" : "bg-slate-200"}`}
                      />
                    )}
                    <span
                      className={`relative grid h-7 w-7 shrink-0 place-items-center rounded-full ${isDone ? "bg-emerald-500 text-white" : isNow ? "bg-brand text-white ring-4 ring-brand/20" : "border-2 border-slate-200 bg-white"}`}
                    >
                      {isDone ? (
                        <Check className="h-4 w-4" strokeWidth={3} />
                      ) : isNow ? (
                        <span className="h-2.5 w-2.5 rounded-full bg-white" />
                      ) : null}
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <div
                        className={`flex flex-wrap items-center gap-2 ${isDone || isNow ? "font-semibold" : "text-slate-400"}`}
                      >
                        {x.label}
                        {isNow && (
                          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand dark:bg-slate-800">
                            Now
                          </span>
                        )}
                      </div>
                      {x.at && <div className="text-sm text-slate-500">{fmt(x.at)}</div>}
                    </div>
                  </li>
                );
              })}
          </ol>
        </section>
      )}

      {/* Pickup branch. Not for an item that goes back: its new code shows the right branch. */}
      {!t.backCode && (
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-slate-500">Pickup branch</h2>
          <div className="mt-1 text-lg font-semibold">{t.to.branch}</div>
          <div className="flex items-start gap-2 text-sm text-slate-600">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <span>{[t.to.address, t.to.city].filter(Boolean).join(", ")}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {phone ? (
              <a
                href={`tel:${phone}`}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-white hover:bg-brand-600"
              >
                <Phone className="h-5 w-5" />
                Call
              </a>
            ) : null}
            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 font-semibold hover:bg-slate-50 ${phone ? "" : "col-span-2"}`}
            >
              <Navigation className="h-5 w-5" />
              Open map
            </a>
          </div>
          {t.to.phone && <div className="mt-2 text-center text-sm text-slate-500">{t.to.phone}</div>}
          {!done && t.status !== "PICKED_UP" && (
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm">
              <IdCard className="h-5 w-5 shrink-0 text-slate-400" />
              <span>To pick up, bring this code and your ID card.</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
