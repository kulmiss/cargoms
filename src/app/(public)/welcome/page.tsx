import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { decorationNow } from "@/lib/decorations";
import { SideDecoration } from "@/components/decoration";
import { fillText } from "@/modules/messages/service";
import { CityPicture } from "../city-picture";
import { exampleItem, publicData } from "../data";
import { CityDrawings, Scene } from "../drawings";
import { CannotSend, CodeForm, Go, HOW, Questions, Steps, Why } from "../parts";
import { qrPath } from "@/lib/qr";

// The public landing page. People who are not logged in see it at "/".
export async function generateMetadata() {
  const s = await getSettings();
  return { title: { absolute: `${s.branding.name}: send and track your items` }, description: s.branding.slogan };
}

export default async function Landing() {
  const data = await publicData();
  const { settings: s, name, track, list, messages, branches, cities } = data;
  const event = decorationNow(s.decoration);
  const ex = exampleItem(branches);
  const qr = qrPath(ex.code);
  const words = {
    company: name,
    code: ex.code,
    branch: ex.to.branch,
    link: `${(process.env.APP_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "")}/t/${ex.code}`,
  };
  // Real customer words, typed by the owner in Settings. No words, no section.
  const reviews = s.reviews.filter((r) => r.text?.trim()).slice(0, 6);

  return (
    <>
      <section className="hero">
        {event && (
          <>
            <SideDecoration event={event.key} className="deco" />
            <SideDecoration event={event.key} className="deco right" />
          </>
        )}
        <div>
          {event && <p className="greet">{event.greeting}</p>}
          <h1>Send a box to another city. We fly it.</h1>
          <p className="lead">
            Bring your box to a {name} branch. Your family, friend or customer picks it up at a branch in their city.
          </p>
          {track ? (
            <CodeForm id="home-code" button="Track my box" />
          ) : (
            <div className="acts">
              <Go href={list ? "/branches" : "/how-it-works"}>{list ? "Find a branch" : "See how it works"}</Go>
            </div>
          )}
        </div>
      </section>
      <Scene />

      {track && (
        <section className="band">
          <div className="split">
            <div>
              <h2>You always know where your box is</h2>
              <p className="lead">
                We scan your box on the way. Type your code on this website to see each step and the time.
              </p>
              <div className="acts">
                <Go href="/track">Track my box</Go>
              </div>
            </div>
            <div className="scr">
              <div>
                <span className="tag">Example</span>
                <div className="now">
                  <div>
                    <b>Ready to pick up</b>
                    <p>
                      {ex.code}, {ex.from.city} to {ex.to.city}
                    </p>
                  </div>
                </div>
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
          {messages && (
            <div className="below">
              <h3>We also send messages by WhatsApp or SMS. The person who picks up gets messages like these:</h3>
              <ul className="msgs">
                <li>
                  {fillText(s.messageTexts.savedReceiver, words)}
                  <time>Mon, 11:15</time>
                </li>
                <li>
                  {fillText(s.messageTexts.ready, words)}
                  <time>Tue, 17:30</time>
                </li>
              </ul>
            </div>
          )}
        </section>
      )}

      <section className="band grey">
        <div className="split top">
          <div>
            <h2>How it works</h2>
            <p className="lead">
              Every box gets a sticker like this one. We scan the QR code (the square pattern) on the way.
            </p>
            <div className="stick">
              <div className="cd">
                {name}
                <span>By plane</span>
              </div>
              <div className="ro">
                {ex.from.code}
                <ArrowRight className="ic" aria-label="to" />
                {ex.to.code}
              </div>
              <div className="q">
                <svg viewBox={`0 0 ${qr.size} ${qr.size}`} aria-hidden shapeRendering="crispEdges">
                  <path transform="translate(1 1)" d={qr.path} />
                </svg>
                <div>
                  <small>Pick up at</small>
                  <b>{ex.to.branch}</b>
                  <p>{ex.to.address}</p>
                </div>
              </div>
              <div className="cd">
                {ex.code}
                <span>Box 1 of 2</span>
              </div>
            </div>
          </div>
          <ol className="steps">
            {HOW.map((x) => (
              <li key={x.title}>
                <h3>{x.title}</h3>
                <p>{x.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {cities.length > 0 && (
        <section className="band">
          <div>
            <h2>Our cities</h2>
            <p className="lead">
              You can send and pick up at every branch.
              {list && " Press a city to see the address and phone number."}
            </p>
            <CityDrawings codes={cities.map((c) => c.code)} />
            <ul className="towns">
              {cities.map((c) => {
                const card = (
                  <>
                    <CityPicture code={c.code} />
                    <span>
                      <b>{c.name}</b>
                      {c.country}, {c.count} {c.count === 1 ? "branch" : "branches"}
                    </span>
                  </>
                );
                return (
                  <li key={c.code}>
                    {list ? (
                      <Link href={`/branches?city=${encodeURIComponent(c.code)}`} prefetch={false} className="town">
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
                  <div className="more">
                    <h3>{branches.length === 1 ? "See our branch" : `See all ${branches.length} branches`}</h3>
                    <Go href="/branches">Branches</Go>
                  </div>
                </li>
              )}
            </ul>
          </div>
        </section>
      )}

      <section className="band grey">
        <div>
          <h2>Why people send with us</h2>
          <Why messages={messages} />
        </div>
      </section>

      {reviews.length > 0 && (
        <section className="band">
          <div>
            <h2>What people say</h2>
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
      )}

      {(s.forbiddenItems.length > 0 || s.maxWeightKg > 0) && (
        <section className="band">
          <div className="split top">
            <div>
              <h2>What you can&apos;t send</h2>
              <p className="lead">
                For safety, we do not take some things. Not sure? Ask at the branch before you pack.
              </p>
              {s.maxWeightKg > 0 && (
                <>
                  <p className="kg">{s.maxWeightKg} kg</p>
                  <p className="lead">This is the most one box can weigh. You can send many boxes with one code.</p>
                </>
              )}
            </div>
            <CannotSend items={s.forbiddenItems} />
          </div>
        </section>
      )}

      <section className="band grey">
        <div className="split top">
          <div>
            <h2>Common questions</h2>
            <p className="lead">Do you have another question? Call your nearest branch.</p>
            {list && (
              <div className="acts">
                <Go href="/branches">Find a phone number</Go>
              </div>
            )}
          </div>
          <Questions data={data} />
        </div>
      </section>

      <section className="band sun end">
        <div>
          <div>
            <h2>Ready to send a box?</h2>
            <p className="lead">Come to your nearest branch. We tell you the price before you pay.</p>
          </div>
          <div className="acts">
            {list && <Go href="/branches">Find a branch</Go>}
            <Go href="/how-it-works" line>
              See how it works
            </Go>
          </div>
        </div>
      </section>
    </>
  );
}
