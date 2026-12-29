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
  Plus,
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

export function Why({ data: { t, messages } }: { data: PublicData }) {
  const all: { icon: LucideIcon; title: string; text: string }[] = [
    {
      icon: Plane,
      title: t("why.plane"),
      text: t("why.planetext"),
    },
    ...(messages
      ? [
          {
            icon: MessageSquareText,
            title: t("why.messages"),
            text: t("why.messagestext"),
          },
        ]
      : []),
    { icon: QrCode, title: t("why.sticker"), text: t("why.stickertext") },
    { icon: IdCard, title: t("why.id"), text: t("why.idtext") },
  ];
  return (
    <ul className="why">
      {all.map((x, i) => (
        <li key={i}>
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
    </span>
  );
}

/** The QR code (the square pattern) of an example item. */
export function Qr({ code }: { code: string }) {
  const { size, path } = qrPath(code);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden shapeRendering="crispEdges">
      <path transform="translate(1 1)" d={path} />
    </svg>
  );
}

/** The sticker that goes on a box. */
export function Sticker({ name, ex }: { name: string; ex: ReturnType<typeof exampleItem> }) {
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
        <Qr code={ex.code} />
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
export function HowSteps({ data: { t } }: { data: PublicData }) {
  return (
    <ol className="steps">
      {([1, 2, 3, 4, 5] as const).map((n) => (
        <li key={n}>
          <h3>{t(`how.step${n}`)}</h3>
          <p>{t(`how.step${n}text`)}</p>
        </li>
      ))}
    </ol>
  );
}

/** Questions that open when you press them. The first one is open, so people see how it works. It needs no JavaScript. */
export function Questions({ data: { questions } }: { data: PublicData }) {
  if (!questions.length) return null;
  return (
    <div className="faq">
      {questions.map((x, i) => (
        <details key={i} open={i === 0}>
          <summary>
            {x.q}
            <Plus className="ic" aria-hidden />
          </summary>
          <p>{x.a}</p>
        </details>
      ))}
    </div>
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
