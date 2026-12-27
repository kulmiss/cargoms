import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { decorationNow } from "@/lib/decorations";
import { SideDecoration } from "@/components/decoration";
import { fillText } from "@/modules/messages/service";
import { Airport } from "../airport";
import { exampleItem, publicData, type PublicData } from "../data";
import { CannotSend, CodeForm, Go, HowSteps, Questions, Sign, Steps, Sticker, Why } from "../parts";

// The public landing page. People who are not logged in see it at "/".
// Each part of the page is one function below. A part with nothing to show returns null.
export async function generateMetadata() {
  const s = await getSettings();
  return { title: { absolute: `${s.branding.name}: send and track your items` }, description: s.branding.slogan };
}

export default async function Landing() {
  const data = await publicData();
  return (
    <>
      <Top data={data} />
      <Tracking data={data} />
      <How data={data} />
      <Cities data={data} />
      <WhyUs data={data} />
      <Reviews data={data} />
      <NotAllowed data={data} />
      <Help data={data} />
      <End data={data} />
    </>
  );
}

type Part = { data: PublicData };

function Top({ data: { settings, name, track, list } }: Part) {
  const event = decorationNow(settings.decoration);
  return (
    <section className="hero">
      {event && <SideDecoration event={event.key} className="deco" />}
      <div>
        {event && <p className="greet">{event.greeting}</p>}
        <h1>Send a box to another city. We fly it.</h1>
        <p className="lead">
          Bring your box to a {name} branch. Your family, friend or customer picks it up at a branch in their city.
        </p>
        {track ? (
          <>
            <CodeForm id="home-code" button="Track my box" />
            <p className="hint">Your code is on your receipt.</p>
          </>
        ) : (
          <div className="acts">
            <Go href={list ? "/branches" : "/how-it-works"}>{list ? "Find a branch" : "See how it works"}</Go>
          </div>
        )}
      </div>
      <Airport company={name} />
    </section>
  );
}

function Tracking({ data: { settings, name, track, messages, branches } }: Part) {
  if (!track) return null;
  const ex = exampleItem(branches);
  const words = {
    company: name,
    code: ex.code,
    branch: ex.to.branch,
    link: `${(process.env.APP_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "")}/t/${ex.code}`,
  };
  return (
    <section className="band">
      <div className="split top">
        <div>
          <h2>You always know where your box is</h2>
          <p className="lead">
            We scan your box on the way. Type your code on this website to see each step and the time.
          </p>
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
              <p className="soft">The person who picks up gets messages like these, by WhatsApp or SMS.</p>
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

function How({ data: { name, branches } }: Part) {
  return (
    <section className="band black">
      <div className="split">
        <div>
          <h2>How it works</h2>
          <p className="lead">
            Every box gets a sticker like this one. We scan the QR code (the square pattern) on the way.
          </p>
          <Sticker name={name} ex={exampleItem(branches)} />
        </div>
        <HowSteps />
      </div>
    </section>
  );
}

function Cities({ data: { list, branches, cities } }: Part) {
  if (!cities.length) return null;
  return (
    <section className="band">
      <div>
        <h2>Our cities</h2>
        <p className="lead">
          You can send and pick up at every branch.
          {list && " Press a city to see the address and phone number."}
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
                  <Link href={`/branches?city=${encodeURIComponent(c.code)}`} prefetch={false}>
                    {card}
                  </Link>
                ) : (
                  card
                )}
              </li>
            );
          })}
          {list && (
            <li>
              <Link href="/branches">
                <span className="sign all">
                  See all
                  <ArrowRight className="ic" aria-hidden />
                </span>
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

function WhyUs({ data }: Part) {
  return (
    <section className="band sun">
      <div>
        <h2>Why people send with us</h2>
        <Why messages={data.messages} />
      </div>
    </section>
  );
}

// Real customer words, typed by the owner in Settings. No words, no section.
function Reviews({ data }: Part) {
  const reviews = data.settings.reviews.filter((r) => r.text?.trim()).slice(0, 6);
  if (!reviews.length) return null;
  return (
    <section className="band grey">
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
  );
}

function NotAllowed({ data: { settings: s } }: Part) {
  if (!s.forbiddenItems.length && !(s.maxWeightKg > 0)) return null;
  return (
    <section className="band">
      <div className="split top">
        <div>
          <h2>What you can&apos;t send</h2>
          <p className="lead">For safety, we do not take some things. Not sure? Ask at the branch before you pack.</p>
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
  );
}

function Help({ data }: Part) {
  return (
    <section className="band grey">
      <div>
        <h2>Common questions</h2>
        <p className="lead">Do you have another question? Call your nearest branch.</p>
        {data.list && (
          <div className="acts">
            <Go href="/branches">Find a phone number</Go>
          </div>
        )}
        <Questions data={data} />
      </div>
    </section>
  );
}

function End({ data }: Part) {
  return (
    <section className="band sun end">
      <div>
        <div>
          <h2>Ready to send a box?</h2>
          <p className="lead">Come to your nearest branch. We tell you the price before you pay.</p>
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
