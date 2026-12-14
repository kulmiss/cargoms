import Link from "next/link";
import { headers } from "next/headers";
import { CheckCircle2, Circle, MapPin, Phone, Package, ArrowRight } from "lucide-react";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { formatDate } from "@/lib/dates";
import { publicTrack } from "@/modules/tracking/service";
import { needsCaptcha, addWrong, clearWrong, newCaptcha, checkCaptcha } from "@/modules/tracking/guard";

export const metadata = { title: "Track your item", robots: { index: false } };

const STATUS_TEXT: Record<string, string> = {
  SAVED: "Saved at the branch", IN_BATCH: "Waiting for the flight", AT_AIRPORT: "At the airport", FLYING: "On the plane", ARRIVED: "Arrived. Going to the pickup branch",
  READY: "Ready to pick up", PICKED_UP: "Picked up", CANCELLED: "Cancelled", RETURNED: "Returned",
};

export default async function TrackCode({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ ct?: string; ca?: string }> }) {
  if (!(await isOn("tracking"))) return <p className="text-center text-slate-500">Tracking is not open now.</p>;
  const { code: raw } = await params;
  const sp = await searchParams;
  const code = decodeURIComponent(raw).toUpperCase();
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";

  if (needsCaptcha(ip)) {
    if (checkCaptcha(sp.ct, sp.ca)) clearWrong(ip);
    else {
      const c = newCaptcha();
      return (
        <div className="card mx-auto max-w-sm p-6 text-center">
          <h1 className="text-lg font-semibold">Please answer this first</h1>
          <p className="mt-1 text-sm text-slate-500">Many wrong codes were typed. This keeps our customers safe.</p>
          <form className="mt-4 space-y-3" method="get">
            <div className="text-3xl font-bold">{c.question} = ?</div>
            <input type="hidden" name="ct" value={c.token} />
            <input name="ca" inputMode="numeric" required autoFocus className="input h-12 text-center text-lg" />
            <button className="h-11 w-full rounded-lg bg-brand font-medium text-white">Continue</button>
            {sp.ca && <p className="text-sm text-red-600">Wrong answer. Try again.</p>}
          </form>
        </div>
      );
    }
  }

  const t = await publicTrack(code);
  if (!t) {
    addWrong(ip);
    return (
      <div className="py-10 text-center">
        <h1 className="text-xl font-semibold">Code not found</h1>
        <p className="mt-1 text-slate-500">Please check the code <span className="font-mono">{code}</span> on your receipt.</p>
        <Link href="/track" className="mt-4 inline-block text-brand hover:underline">Try again</Link>
      </div>
    );
  }
  const s = await getSettings();
  const fmt = (d: Date | null) => (d ? formatDate(d, { timeZone: t.timeZone, calendar: s.calendar, time: true }) : "");
  const done = t.status === "CANCELLED" || t.status === "RETURNED";
  const lastIdx = t.steps.reduce((m, x, i) => (x.at ? i : m), 0);
  return (
    <div className="space-y-4">
      <div className="card p-5 text-center">
        <div className="text-xs text-slate-500">Tracking code</div>
        <div className="font-mono text-3xl font-bold tracking-wider">{t.code}</div>
        <div className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-semibold ${t.status === "READY" ? "bg-emerald-100 text-emerald-800" : t.status === "PICKED_UP" ? "bg-violet-100 text-violet-800" : done ? "bg-red-100 text-red-800" : "bg-blue-100 text-blue-800"}`}>{STATUS_TEXT[t.status]}</div>
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <span className="font-medium">{t.from.city}</span><ArrowRight className="h-4 w-4 text-slate-400" /><span className="font-medium">{t.to.city}</span>
          <span className="flex items-center gap-1 text-slate-500"><Package className="h-4 w-4" />{t.boxes} box(es)</span>
        </div>
      </div>
      {!done && (
        <div className="card p-5">
          <ol className="relative ml-3 border-l-2 border-slate-200 dark:border-slate-700">
            {t.steps.map((x, i) => (
              <li key={x.key} className="mb-5 ml-5 last:mb-0">
                <span className="absolute -left-[11px] bg-white dark:bg-slate-900">{x.at || i <= lastIdx ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5 text-slate-300" />}</span>
                <div className={x.at || i <= lastIdx ? "font-medium" : "text-slate-400"}>{x.label}</div>
                {x.at && <div className="text-xs text-slate-500">{fmt(x.at)}</div>}
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="card p-5">
        <div className="text-xs font-semibold uppercase text-slate-500">Pickup branch</div>
        <div className="mt-1 text-lg font-semibold">{t.to.branch}, {t.to.city}</div>
        {t.to.address && <div className="mt-1 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"><MapPin className="h-4 w-4" />{t.to.address}</div>}
        {t.to.phone && <a href={`tel:${t.to.phone.replace(/\s/g, "")}`} className="mt-1 flex items-center gap-2 text-sm text-brand"><Phone className="h-4 w-4" />{t.to.phone}</a>}
        <p className="mt-3 text-sm text-slate-500">Bring this code and your ID card to pick up.</p>
      </div>
    </div>
  );
}
