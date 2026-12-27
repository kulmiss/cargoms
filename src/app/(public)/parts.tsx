import Link from "next/link";
import {
  ArrowRight,
  Ban,
  Banknote,
  BatteryLow,
  Flame,
  IdCard,
  MessageSquareText,
  Pill,
  Plane,
  QrCode,
  Swords,
  X,
  type LucideIcon,
} from "lucide-react";
import type { exampleItem, PublicData } from "./data";
import { qrPath } from "@/lib/qr";
import { goTrack } from "./(pages)/track/actions";

// Pieces that more than one public page uses.

/** The yellow top of a page. */
export function Head({ title, text }: { title: string; text?: string }) {
  return (
    <section className="band sun head">
      <div>
        <h1>{title}</h1>
        {text && <p className="lead">{text}</p>}
      </div>
    </section>
  );
}

/** The box where people type their code. */
export function CodeForm({ id, code = "", button = "Track", autoFocus = false }: CodeFormProps) {
  return (
    <form action={goTrack} role="search" className="code">
      <label htmlFor={id}>
        <span className="sr-only">Tracking code</span>
        <input
          id={id}
          key={code}
          name="code"
          defaultValue={code}
          required
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="search"
          placeholder="Code, like ADD-48213"
        />
      </label>
      <button className="btn">{button}</button>
    </form>
  );
}
type CodeFormProps = { id: string; code?: string; button?: string; autoFocus?: boolean };

export type Step = { label: string; time: string; state: "done" | "now" | "next" };
const STEP_CLASS = { done: "y", now: "y c", next: "" };
/** The steps of an item, with the time of each step. */
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="tl">
      {steps.map((s) => (
        <li key={s.label} className={STEP_CLASS[s.state]} aria-current={s.state === "now" ? "step" : undefined}>
          <span>{s.label}</span>
          {s.time && <time>{s.time}</time>}
        </li>
      ))}
    </ol>
  );
}

export function Why({ messages }: { messages: boolean }) {
  const all: { icon: LucideIcon; title: string; text: string }[] = [
    {
      icon: Plane,
      title: "It goes by plane",
      text: "Boxes between cities fly. We take them to the airport and collect them.",
    },
    ...(messages
      ? [
          {
            icon: MessageSquareText,
            title: "You get messages",
            text: "By WhatsApp or SMS, to the sender and to the person who picks up.",
          },
        ]
      : []),
    { icon: QrCode, title: "Every box has a QR sticker", text: "We scan it on the way, so we know where it is." },
    { icon: IdCard, title: "We check the ID", text: "We give the box only to the right person." },
  ];
  return (
    <ul className="why">
      {all.map((x) => (
        <li key={x.title}>
          <x.icon className="ic" aria-hidden />
          <h3>{x.title}</h3>
          <p>{x.text}</p>
        </li>
      ))}
    </ul>
  );
}

// The owner writes the list in Settings, so we look at the words to pick a small picture.
const ICONS: [RegExp, LucideIcon][] = [
  [/weapon|gun|knife|knives/i, Swords],
  [/drug|medicine/i, Pill],
  [/fire|gas|fuel|petrol/i, Flame],
  [/cash|money/i, Banknote],
  [/batter/i, BatteryLow],
];
export function CannotSend({ items }: { items: string[] }) {
  return (
    <ul className="no">
      {items.map((item) => {
        const Icon = ICONS.find(([words]) => words.test(item))?.[1] ?? Ban;
        return (
          <li key={item}>
            <Icon className="ic" aria-hidden />
            {item}
            <X className="ic" aria-hidden />
          </li>
        );
      })}
    </ul>
  );
}

/** A yellow airport sign with the letters of a city. The name of the city is always next to it. */
export function Sign({ code }: { code: string }) {
  return (
    <span className="sign" aria-hidden>
      {code}
      <ArrowRight className="ic" />
    </span>
  );
}

/** The sticker that goes on a box. */
export function Sticker({ name, ex }: { name: string; ex: ReturnType<typeof exampleItem> }) {
  const qr = qrPath(ex.code);
  return (
    <div className="stick">
      <div>
        <span>{name}</span>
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
        <p>
          Pick up at
          <b>{ex.to.branch}</b>
          {ex.to.address}
        </p>
      </div>
      <div>
        <span>{ex.code}</span>
        <span>Box 1 of 2</span>
      </div>
    </div>
  );
}

/** The 5 steps, from bringing the box to picking it up. */
export function HowSteps() {
  return (
    <ol className="steps">
      {HOW.map((x) => (
        <li key={x.title}>
          <h3>{x.title}</h3>
          <p>{x.text}</p>
        </li>
      ))}
    </ol>
  );
}

const HOW = [
  {
    title: "Bring your box",
    text: "Come to any branch. Tell us the name and phone number of the person who will pick it up.",
  },
  {
    title: "Pay, or let them pay",
    text: "We tell you the price at the counter. You can pay now, or the other person can pay at pickup.",
  },
  { title: "Get your code", text: "You get a receipt with a code. We put a QR sticker on every box." },
  { title: "We fly it", text: "We take your box to the airport. It flies to the other city." },
  { title: "They pick it up", text: "They come to the branch with the code and an ID card." },
];

export function Questions({ data }: { data: PublicData }) {
  const days = data.settings.notPickedUpDays;
  const all = [
    {
      q: "How much does it cost?",
      a: "It depends on what you send, the weight and the cities. We tell you the price at the branch before you pay.",
    },
    { q: "What do I need for pickup?", a: "Your code and your ID card." },
    {
      q: "Can someone else pick up my box?",
      a: "Yes, if the receiver says yes first. That person must show an ID card.",
    },
    ...(days ? [{ q: "How long do you keep my box?", a: `Please come within ${days} days after it is ready.` }] : []),
    {
      q: "My code does not work. What can I do?",
      a: "Check the letters and numbers on your receipt. Then call the branch.",
    },
    { q: "My box is damaged. What can I do?", a: "Tell the staff at the branch." },
  ];
  return (
    <dl className="faq">
      {all.map((x) => (
        <div key={x.q}>
          <dt>{x.q}</dt>
          <dd>{x.a}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A button that is a link. */
export function Go({ href, line, children }: { href: string; line?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={line ? "btn line" : "btn"}>
      {children}
    </Link>
  );
}
