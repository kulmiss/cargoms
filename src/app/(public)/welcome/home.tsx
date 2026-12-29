import { Fragment } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { decorationNow } from "@/lib/decorations";
import { SideDecoration } from "@/components/decoration";
import type { MovePart, OwnPart } from "@/lib/website";
import { fillText } from "@/modules/messages/service";
import { Airport } from "../airport";
import { exampleItem, type PublicData } from "../data";
import { CannotSend, CodeForm, Go, HowSteps, Questions, Sign, Steps, Sticker, Why } from "../parts";

// The landing page. Each part is one function below. A part with nothing to show returns null.
// data-part = the name of the part in PARTS (src/lib/website.ts). The "Landing page" screen uses it to find the part.
export function Home({ data }: { data: PublicData }) {
  return (
    <>
      <Top data={data} />
      {middle(data)}
    </>
  );
}

/** All parts under the top. White and gray take turns, also when the super admin hides, moves or adds a part. */
function middle(data: PublicData) {
  let band = "band";
  return data.parts.map((key) => {
    const own = data.own.find((o) => o.id === key);
    // Called as functions, not as tags: an empty part gives null, and then the next part keeps the color.
    const view = own ? Own({ part: own, band }) : VIEWS[key as MovePart]({ data, band });
    // These two have their own color.
    if (view && key !== "how" && key !== "end") band = band === "band" ? "band grey" : "band";
    return <Fragment key={key}>{view}</Fragment>;
  });
}

/** band = the class of the part: white or gray. */
type Part = { data: PublicData; band: string };

const VIEWS: Record<MovePart, (p: Part) => React.ReactNode> = {
  tracking: Tracking,
  how: How,
  cities: Cities,
  why: WhyUs,
  reviews: Reviews,
  cannot: NotAllowed,
  help: Help,
  end: End,
};

/** A part that the super admin made: a title, a text and a picture. An empty part does not show. */
function Own({ part: { id, title, text, image }, band }: { part: OwnPart; band: string }) {
  if (!title && !text && !image) return null;
  const words = (
    <div>
      {title && <h2>{title}</h2>}
      {text && <p className="lead lines">{text}</p>}
    </div>
  );
  return (
    <section className={band} data-part={id}>
      {image ? (
        <div className={title || text ? "split" : undefined}>
          {(title || text) && words}
          <img className="photo" src={image} alt="" loading="lazy" />
        </div>
      ) : (
        words
      )}
    </section>
  );
}

function Top({ data }: { data: PublicData }) {
  const { settings, track, list, t } = data;
  const event = decorationNow(settings.decoration);
  return (
    <section className="hero" data-part="top">
      {event && <SideDecoration event={event.key} className="deco" />}
      <div>
        {event && <p className="greet">{event.greeting}</p>}
        <h1>{t("top.title")}</h1>
        <p className="lead">{t("top.text")}</p>
        {track ? (
          <>
            <CodeForm id="home-code" button={t("top.button")} />
            <p className="hint">{t("top.hint")}</p>
            {list && (
              <div className="new">
                <p>
                  <b>{t("top.send")}</b>
                  {t("top.sendtext")}
                </p>
                <Go href="/branches" line>
                  Find a branch
                </Go>
              </div>
            )}
          </>
        ) : (
          <div className="acts">
            <Go href={list ? "/branches" : "/how-it-works"}>{list ? "Find a branch" : "See how it works"}</Go>
          </div>
        )}
      </div>
      <Airport data={data} />
    </section>
  );
}

function Tracking({ data: { settings, name, track, messages, branches, t }, band }: Part) {
  if (!track) return null;
  const ex = exampleItem(branches);
  const words = {
    company: name,
    code: ex.code,
    branch: ex.to.branch,
    link: `${(process.env.APP_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "")}/t/${ex.code}`,
  };
  return (
    <section className={band} data-part="tracking">
      <div className="split top">
        <div>
          <h2>{t("tracking.title")}</h2>
          <p className="lead">{t("tracking.text")}</p>
          {messages && (
            <>
              <ul className="msgs">
                <li>
                  {fillText(settings.messageTexts.savedReceiver, words)}
                  <time>Mon, 11:15</time>
                </li>
                <li>
                  {fillText(settings.messageTexts.ready, words)}
                  <time>Tue, 17:30</time>
                </li>
              </ul>
              <p className="soft">{t("tracking.note")}</p>
            </>
          )}
        </div>
        <div className="scr dark">
          <div className="now">
            <div>
              <b>Ready to pick up</b>
              <p>
                {ex.code}, {ex.from.city} to {ex.to.city}
              </p>
            </div>
            <span className="tag">Example</span>
          </div>
          <div>
            <Steps
              steps={[
                { label: "Saved at the branch", time: "Mon, 11:15", state: "done" },
                { label: "Given to the airline", time: "Tue, 07:10", state: "done" },
                { label: `Arrived in ${ex.to.city}`, time: "Tue, 13:45", state: "done" },
                { label: "Ready to pick up", time: "Tue, 17:30", state: "now" },
                { label: "Picked up", time: "", state: "next" },
              ]}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function How({ data }: Part) {
  const { name, branches, t } = data;
  return (
    <section className="band black" data-part="how">
      <div className="split">
        <div>
          <h2>{t("how.title")}</h2>
          <p className="lead">{t("how.text")}</p>
          <Sticker name={name} ex={exampleItem(branches)} />
        </div>
        <HowSteps data={data} />
      </div>
    </section>
  );
}

function Cities({ data: { list, branches, cities, t }, band }: Part) {
  if (!cities.length) return null;
  return (
    <section className={band} data-part="cities">
      <div>
        <h2>{t("cities.title")}</h2>
        <p className="lead">
          {t("cities.text")} {list && t("cities.press")}
        </p>
        <ul className="towns">
          {cities.map((c) => {
            const card = (
              <>
                <Sign code={c.code} />
                <b>{c.name}</b>
                <span>
                  {c.country}, {c.count} {c.count === 1 ? "branch" : "branches"}
                </span>
              </>
            );
            return (
              <li key={c.code}>
                {list ? (
                  <Link className="town" href={`/branches?city=${encodeURIComponent(c.code)}`} prefetch={false}>
                    {card}
                  </Link>
                ) : (
                  <div className="town">{card}</div>
                )}
              </li>
            );
          })}
          {list && (
            <li>
              <Link className="town all" href="/branches">
                <ArrowRight className="ic" aria-hidden />
                <b>{branches.length === 1 ? "Our branch" : `All ${branches.length} branches`}</b>
                <span>With address and phone number</span>
              </Link>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

function WhyUs({ data, band }: Part) {
  return (
    <section className={band} data-part="why">
      <div>
        <h2>{data.t("why.title")}</h2>
        <Why data={data} />
      </div>
    </section>
  );
}

// Real customer words, typed by the super admin. No words, no section.
function Reviews({ data: { reviews, t }, band }: Part) {
  if (!reviews.length) return null;
  return (
    <section className={band} data-part="reviews">
      <div>
        <h2>{t("reviews.title")}</h2>
        <div className="says">
          {reviews.map((r, i) => (
            <figure key={i}>
              <blockquote>{r.text}</blockquote>
              <figcaption>{[r.name, r.city].filter(Boolean).join(", ")}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function NotAllowed({ data: { settings: s, t }, band }: Part) {
  if (!s.forbiddenItems.length && !(s.maxWeightKg > 0)) return null;
  return (
    <section className={band} data-part="cannot">
      <div className="split top">
        <div>
          <h2>{t("cannot.title")}</h2>
          <p className="lead">{t("cannot.text")}</p>
          {s.maxWeightKg > 0 && (
            <>
              <p className="kg">{s.maxWeightKg} kg</p>
              <p className="lead">{t("cannot.weight")}</p>
            </>
          )}
        </div>
        <CannotSend items={s.forbiddenItems} />
      </div>
    </section>
  );
}

function Help({ data, band }: Part) {
  return (
    <section className={band} data-part="help">
      <div className="split top">
        <div>
          <h2>{data.t("help.title")}</h2>
          <p className="lead">{data.t("help.text")}</p>
          {data.list && (
            <div className="acts">
              <Go href="/branches">Find a phone number</Go>
            </div>
          )}
        </div>
        <Questions data={data} />
      </div>
    </section>
  );
}

function End({ data }: Part) {
  return (
    <section className="band sun end" data-part="end">
      <div>
        <div>
          <h2>{data.t("end.title")}</h2>
          <p className="lead">{data.t("end.text")}</p>
        </div>
        <div className="acts">
          {data.list && <Go href="/branches">Find a branch</Go>}
          <Go href="/how-it-works" line>
            See how it works
          </Go>
        </div>
      </div>
    </section>
  );
}
