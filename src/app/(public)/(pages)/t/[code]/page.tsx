import { ipFrom } from "@/lib/https";
import { headers } from "next/headers";
import { Navigation, Phone } from "lucide-react";
import { isOn } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { formatDate } from "@/lib/dates";
import { publicTrack } from "@/modules/tracking/service";
import { parseScan } from "@/modules/scan/parse";
import {
  needsCaptcha,
  addWrong,
  clearWrong,
  newCaptcha,
  checkCaptcha,
  mustWait,
  oneAtATime,
} from "@/modules/tracking/guard";
import { TrackSearch, TrackingOff } from "../../track/search-bar";
import { TripPicture } from "../../../airport";
import { Steps } from "../../../parts";
import { mapLink } from "../../../map-link";

export const metadata = { title: "Track your item", robots: { index: false } };

// The words for each step.
function look(status: string, city: string, branch: string): { title: string; text: string } {
  switch (status) {
    case "SAVED":
      return { title: "Saved at the branch", text: "We have your item. It will go on a flight soon." };
    case "IN_BATCH":
      return { title: "Waiting for the flight", text: "Your item is packed and waits for the flight." };
    case "AT_AIRPORT":
      return { title: "At the airport", text: "Your item is with the airline. It is on the way." };
    case "ARRIVED":
      return { title: `Arrived in ${city}`, text: "Your item is going to the pickup branch now." };
    case "READY":
      return { title: "Ready to pick up", text: "Come to the branch with this code and your ID card." };
    case "PICKED_UP":
      return { title: "Picked up", text: "This item was picked up. Thank you!" };
    case "CANCELLED":
      return { title: "Cancelled", text: `This item was cancelled. Please call ${branch}.` };
    default:
      return { title: "Returned", text: `This item was sent back. Please call ${branch}.` };
  }
}

export default async function TrackCode({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await isOn("tracking"))) return <TrackingOff />;
  const { code: raw } = await params;
  const asked = await searchParams;
  // An address with the same word two times (?ct=a&ct=b) gives a list, not a text. Before, the small sum crashed on it.
  const one = (key: string) => [asked[key]].flat()[0];
  const sp = { ct: one("ct"), ca: one("ca"), b: one("b") };
  // A broken address (like %E0%A4) must not crash the page: then use the text as it is.
  let code = raw;
  try {
    code = decodeURIComponent(raw);
  } catch {}
  // People type "add 48213", or the box code on the sticker (ADD-48213-2). Before, only ADD-48213 was found.
  const typed = parseScan(code);
  code = typed?.code ?? code.trim().toUpperCase().slice(0, 40);
  if (!typed && /^\d{5,6}$/.test(code))
    return (
      <Note code={code}>
        <h1>Please add the 3 letters</h1>
        <p className="lead">
          A code starts with 3 letters, like <b>ADD-{code}</b>. The letters are on your receipt.
        </p>
      </Note>
    );
  const h = await headers();
  const ip = ipFrom((n) => h.get(n)) || "local";

  // The limits and the look-up together, one at a time for each address (see oneAtATime).
  const found = await oneAtATime(ip, async () => {
    if (await mustWait(ip)) return "wait";
    if (await needsCaptcha(ip)) {
      if (!(await checkCaptcha(sp.ct, sp.ca, ip))) return "sum";
      await clearWrong(ip);
    }
    const item = await publicTrack(code);
    if (!item) await addWrong(ip);
    return item;
  });

  if (found === "wait")
    return (
      <Note code={code}>
        <h1>Please wait 15 minutes</h1>
        <p className="lead">Too many wrong tries. This keeps our customers safe. Please try again later.</p>
      </Note>
    );

  if (found === "sum") {
    const c = newCaptcha();
    return (
      <Note code={code}>
        <h1>Please answer this first</h1>
        <p className="lead">Many wrong codes were typed. This keeps our customers safe.</p>
        <form className="sum" method="get">
          <label htmlFor="sum-answer">{c.question} = ?</label>
          <input type="hidden" name="ct" value={c.token} />
          {sp.b && <input type="hidden" name="b" value={sp.b} />}
          <input id="sum-answer" name="ca" inputMode="numeric" required autoFocus aria-label="Your answer" />
          <button className="btn">Continue</button>
        </form>
        {sp.ca && <p className="bad">Wrong answer. Try again.</p>}
      </Note>
    );
  }

  const t = found;
  if (!t) {
    return (
      <Note code={code}>
        <h1>We can not find this code</h1>
        <p className="lead">
          Please check <b>{code}</b> on your receipt. Fix it in the box above and press Track.
        </p>
      </Note>
    );
  }

  const s = await getSettings();
  const fmt = (d: Date | null) => (d ? formatDate(d, { timeZone: t.timeZone, calendar: s.calendar, time: true }) : "");
  const done = t.status === "CANCELLED" || t.status === "RETURNED";
  const lastIdx = t.steps.reduce((m, x, i) => (x.at ? i : m), 0);
  const allDone = t.status === "PICKED_UP";
  // A cancelled item, or an item returned before its flight, is at the SENDER's branch: show that branch.
  // Before, the page showed the pickup branch, in another country, and said "call the branch".
  const stopped = done && t.atSender;
  const br = stopped ? t.from : t.to;
  const L = look(t.status, t.to.city, br.branch);
  const boxNo = Number(sp.b ?? typed?.box);
  const showBox = Number.isInteger(boxNo) && boxNo >= 1 && boxNo <= t.boxes && t.boxes > 1;
  const phone = br.phone?.replace(/\s/g, "");
  const mapUrl = mapLink({ lat: br.lat, lng: br.lng, address: br.address, name: br.branch, city: br.city });

  const reached = (key: string) => lastIdx >= t.steps.findIndex((x) => x.key === key);
  // How far the box is on the drawing, from 0 (first branch) to 1 (pickup branch).
  const part = reached("READY") ? 1 : reached("ARRIVED") ? 0.78 : reached("AT_AIRPORT") ? 0.34 : 0;

  return (
    <>
      <TrackSearch code={t.code} />
      <section className="band pull">
        <div className="scr wide">
          {!done && <TripPicture from={t.from.city} to={t.to.city} part={part} flying={part > 0 && part < 1} />}

          {/* Status: the most important part, at the top */}
          <div className={done ? "now stop" : "now"}>
            <div>
              <h1>{L.title}</h1>
              <p>
                {t.backCode ? `Your item goes back to ${t.from.branch}, ${t.from.city}. It has a new code.` : L.text}
              </p>
              {t.backCode && (
                <div className="acts">
                  <a href={`/t/${t.backCode}`} className="btn">
                    Track {t.backCode}
                  </a>
                </div>
              )}
            </div>
            <p>
              <b className="id">{t.code}</b>
              {done && `${t.from.city} to ${t.to.city}, `}
              {showBox ? `This is box ${boxNo} of ${t.boxes}` : t.boxes === 1 ? "1 box" : `${t.boxes} boxes`}
            </p>
          </div>

          {!done && (
            <div>
              <Steps
                steps={t.steps.map((x, i) => ({
                  label: x.key === "ARRIVED" ? `Arrived in ${t.to.city}` : x.label,
                  time: fmt(x.at),
                  state: allDone || i < lastIdx ? "done" : i === lastIdx ? "now" : "next",
                }))}
              />
            </div>
          )}

          {/* Pickup branch. Not for an item that goes back: its new code shows the right branch. */}
          {!t.backCode && (
            <div className="pick">
              <div>
                <h2 className="soft">{stopped ? "The item is at this branch" : "Pickup branch"}</h2>
                <h3>{br.branch}</h3>
                <p>{[br.address, br.city].filter(Boolean).join(", ")}</p>
                {!done && !allDone && <p className="soft">To pick up, bring this code and your ID card.</p>}
              </div>
              <div className="acts">
                {phone && (
                  <a href={`tel:${phone}`} className="btn">
                    <Phone className="ic" aria-hidden />
                    {br.phone}
                  </a>
                )}
                <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="btn line">
                  <Navigation className="ic" aria-hidden />
                  Open map
                </a>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

/** A white box under the code box, for a short text (wrong code, wait, small question). */
function Note({ code, children }: { code: string; children: React.ReactNode }) {
  return (
    <>
      <TrackSearch code={code} />
      <section className="band pull">
        <div className="scr">
          <div>{children}</div>
        </div>
      </section>
    </>
  );
}
