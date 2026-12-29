// The customer website: what the super admin can change on the "Landing page" screen (colors, texts, picture).
// They are only for the customer website. The staff pages keep the brand color (Settings > Branding).

// ---------- Texts ----------
type Field = { label: string; text: string; max: number; hint?: string };
type Part = { name: string; fields: Record<string, Field> };

const title = (text: string, label = "Title"): Field => ({ label, text, max: 80 });
const words = (text: string, label = "Text", hint?: string): Field => ({ label, text, max: 300, hint });

/** The parts of Home, from top to bottom, with every text and its first words. {company} and {kg} are filled in. */
export const PARTS = {
  top: {
    name: "Top of the page",
    fields: {
      title: title("Send a box to another city. We fly it."),
      text: words(
        "Bring your box to a {company} branch. Your family, friend or customer picks it up at a branch in their city.",
      ),
      button: { label: "Button", text: "Track my box", max: 24 },
      hint: title("Your code is on your receipt.", "Small text under the code box"),
      send: {
        ...title("Want to send a box?", "Line for new customers"),
        hint: "This line and its text show only when tracking and the page with all branches are on.",
      },
      sendtext: title("Bring it to a branch near you.", "Text under this line"),
    },
  },
  tracking: {
    name: "Track a box",
    fields: {
      title: title("You always know where your box is"),
      text: words("We scan your box on the way. Type your code on this website to see each step and the time."),
      note: words(
        "The person who picks up gets messages like these, by WhatsApp or SMS.",
        "Text under the messages",
        "The 2 messages come from Settings > Message texts.",
      ),
    },
  },
  how: {
    name: "How it works",
    fields: {
      title: title("How it works"),
      text: words("Every box gets a sticker like this one. We scan the QR code (the square pattern) on the way."),
      step1: title("Bring your box", "Step 1"),
      step1text: words(
        "Come to any branch. Tell us the name and phone number of the person who will pick it up.",
        "Step 1, text",
      ),
      step2: title("Pay, or let them pay", "Step 2"),
      step2text: words(
        "We tell you the price at the counter. You can pay now, or the other person can pay at pickup.",
        "Step 2, text",
      ),
      step3: title("Get your code", "Step 3"),
      step3text: words("You get a receipt with a code. We put a QR sticker on every box.", "Step 3, text"),
      step4: title("We fly it", "Step 4"),
      step4text: words("We take your box to the airport. It flies to the other city.", "Step 4, text"),
      step5: title("They pick it up", "Step 5"),
      step5text: words("They come to the branch with the code and an ID card.", "Step 5, text"),
    },
  },
  cities: {
    name: "Our cities",
    fields: {
      title: title("Our cities"),
      text: words("You can send and pick up at every branch."),
      press: words(
        "Press a city to see the address and phone number.",
        "Second text",
        "It shows only when the page with all branches is on. The cities come from Branches.",
      ),
    },
  },
  why: {
    name: "Why people send with us",
    fields: {
      title: title("Why people send with us"),
      plane: title("It goes by plane", "Point 1"),
      planetext: words("Boxes between cities fly. We take them to the airport and collect them.", "Point 1, text"),
      messages: title("You get messages", "Point 2"),
      messagestext: words(
        "By WhatsApp or SMS, to the sender and to the person who picks up.",
        "Point 2, text",
        "Point 2 shows only when Messages is on in Feature Switches.",
      ),
      sticker: title("Every box has a QR sticker", "Point 3"),
      stickertext: words("We scan it on the way, so we know where it is.", "Point 3, text"),
      id: title("We check the ID", "Point 4"),
      idtext: words("We give the box only to the right person.", "Point 4, text"),
    },
  },
  reviews: {
    name: "What people say",
    fields: { title: title("What people say") },
  },
  cannot: {
    name: "What you can't send",
    fields: {
      title: title("What you can't send"),
      text: words("For safety, we do not take some things. Not sure? Ask at the branch before you pack."),
      weight: words(
        "This is the most one box can weigh. You can send many boxes with one code.",
        "Text under the weight",
        "The list and the weight come from Settings > Rules.",
      ),
    },
  },
  help: {
    name: "Common questions",
    fields: {
      title: title("Common questions"),
      text: words("Do you have another question? Call your nearest branch."),
    },
  },
  end: {
    name: "End of the page",
    fields: {
      title: title("Ready to send a box?"),
      text: words("Come to your nearest branch. We tell you the price before you pay."),
    },
  },
} satisfies Record<string, Part>;

export type PartKey = keyof typeof PARTS;
export type TextKey = { [P in PartKey]: `${P}.${keyof (typeof PARTS)[P]["fields"] & string}` }[PartKey];

/** Every text by its key, like "top.title". */
export const TEXTS = Object.fromEntries(
  Object.entries<Part>(PARTS).flatMap(([part, p]) =>
    Object.entries(p.fields).map(([field, f]) => [`${part}.${field}`, f]),
  ),
) as Record<TextKey, Field>;

export type Question = { q: string; a: string };
export type Review = { name: string; city: string; text: string };
/** A part that the super admin made. id = "own-" and some letters. */
export type OwnPart = { id: string; title: string; text: string; image: string };
/** The parts that can be moved and hidden: all but the top, which is always the first. */
export type MovePart = Exclude<PartKey, "top">;
export const MOVE_PARTS = (Object.keys(PARTS) as PartKey[]).filter((p): p is MovePart => p !== "top");

export const FIRST_QUESTIONS: Question[] = [
  {
    q: "How much does it cost?",
    a: "It depends on what you send, the weight and the cities. We tell you the price at the branch before you pay.",
  },
  { q: "What do I need for pickup?", a: "Your code and your ID card." },
  {
    q: "Can someone else pick up my box?",
    a: "Yes, if the receiver says yes first. That person must show an ID card.",
  },
  { q: "How long do you keep my box?", a: "Please come within {days} days after it is ready." },
  {
    q: "My code does not work. What can I do?",
    a: "Check the letters and numbers on your receipt. Then call the branch.",
  },
  { q: "My box is damaged. What can I do?", a: "Tell the staff at the branch." },
];

/** The most letters in a box, and the most lines in a list. */
export const WEBSITE_LIMITS = {
  questions: 12,
  question: 120,
  answer: 400,
  reviews: 6,
  review: 300,
  name: 40,
  own: 6,
  ownTitle: 80,
  ownText: 800,
};

export type WebsiteSettings = {
  mainColor: string;
  accentColor: string;
  /** The photo at the top. Empty = the drawing of the plane. */
  topImage: string;
  /** Only the texts that are changed. A text that is not here has its first words. */
  texts: Partial<Record<TextKey, string>>;
  /** null = the first questions. */
  questions: Question[] | null;
  /** Real words of customers. No words = this part does not show. */
  reviews: Review[];
  own: OwnPart[];
  /** The parts from top to bottom, own parts too. Empty = the first order. Read it with partOrder(). */
  order: string[];
  /** Parts that customers do not see. */
  hidden: string[];
};

export const DEFAULT_WEBSITE: WebsiteSettings = {
  mainColor: "#ffee00",
  accentColor: "#d9300f",
  topImage: "",
  texts: {},
  questions: null,
  reviews: [],
  own: [],
  order: [],
  hidden: [],
};

/**
 * All parts from top to bottom. A part that is not in the saved order gets a place too: a part that came with an update
 * goes after the part before it, and an own part goes above the end of the page.
 */
export function partOrder({ order, own }: Pick<WebsiteSettings, "order" | "own">): string[] {
  const all = [...MOVE_PARTS, ...own.map((o) => o.id)];
  const out = [...new Set(order)].filter((p) => all.includes(p));
  MOVE_PARTS.forEach((p, i) => {
    if (!out.includes(p)) out.splice(i ? out.indexOf(MOVE_PARTS[i - 1]) + 1 : 0, 0, p);
  });
  for (const o of own) if (!out.includes(o.id)) out.splice(out.at(-1) === "end" ? out.length - 1 : out.length, 0, o.id);
  return out;
}

/** The name of a part in easy words. */
export const partName = (key: string, own: OwnPart[]) =>
  Object.hasOwn(PARTS, key) ? PARTS[key as PartKey].name : own.find((o) => o.id === key)?.title.trim() || "New part";

/** Words the system fills in. */
export const FILL_WORDS = { company: "the company name", days: "days to keep a box", kg: "the most kg of one box" };

/** A wrong word like {compani} in a text, or null. It would leave a hole in the text. */
export const wrongWord = (text: string) =>
  text.match(/\{\w*\}/g)?.find((w) => !Object.hasOwn(FILL_WORDS, w.slice(1, -1))) ?? null;
export const wrongWordText = (w: string) =>
  `The system does not know ${w}. You can use ${Object.keys(FILL_WORDS)
    .map((k) => `{${k}}`)
    .join(", ")}.`;

/** Gives the text for a key: the changed one, or the first one. */
export function siteTexts(site: WebsiteSettings, fill: Record<keyof typeof FILL_WORDS, string>) {
  const full = (text: string) =>
    text.replace(/\{(\w+)\}/g, (all, k) => (Object.hasOwn(fill, k) ? fill[k as keyof typeof fill] : all));
  return {
    t: (key: TextKey) => full(site.texts[key] || TEXTS[key].text),
    // A line with an empty box is not ready, so it does not show.
    questions: (site.questions ?? FIRST_QUESTIONS)
      .filter((x) => x.q.trim() && x.a.trim() && (fill.days || !x.a.includes("{days}")))
      .map((x) => ({ q: full(x.q), a: full(x.a) })),
    reviews: site.reviews.filter((r) => r.text.trim()),
    own: site.own.map((o) => ({ ...o, title: full(o.title), text: full(o.text) })),
    /** The parts that show, from top to bottom. */
    parts: partOrder(site).filter((p) => !site.hidden.includes(p)),
  };
}

// ---------- Colors ----------
// Big yellow parts use the main color, the most important buttons use the accent color.
export const COLORS: Record<"mainColor" | "accentColor", { name: string; color: string }[]> = {
  mainColor: [
    { name: "Bright yellow", color: "#ffee00" },
    { name: "Warm yellow", color: "#ffd21a" },
    { name: "Gold", color: "#ffbf00" },
    { name: "Light yellow", color: "#fff566" },
    { name: "Yellow green", color: "#e6f500" },
  ],
  accentColor: [
    { name: "Red", color: "#d9300f" },
    { name: "Blue", color: "#1f46e0" },
    { name: "Green", color: "#00785a" },
    { name: "Purple", color: "#7a2fd0" },
    { name: "Pink", color: "#c2186b" },
  ],
};

const BLACK = "#141414";
const WHITE = "#ffffff";

/** How bright a color like #ffee00 is, from 0 (black) to 1 (white). */
function brightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** How easy it is to read one color on the other: 1 (not at all) to 21 (black on white). 4.5 is good for normal text. */
export function contrast(a: string, b: string) {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** Black or white: the one that is easier to read on this color. */
export const textOn = (color: string) => (contrast(color, BLACK) >= contrast(color, WHITE) ? BLACK : WHITE);

/** Problems of the 2 colors in easy words. The person can still use them. */
export function colorWarnings({ mainColor, accentColor }: Pick<WebsiteSettings, "mainColor" | "accentColor">) {
  const out: string[] = [];
  for (const [name, c] of [
    ["main", mainColor],
    ["accent", accentColor],
  ])
    if (contrast(c, textOn(c)) < 4.5)
      out.push(`Text on the ${name} color is hard to read. Pick a lighter or a darker color.`);
  // Lines, signs and numbers in the main color are on black.
  if (contrast(mainColor, BLACK) < 3) out.push("The main color is hard to see on black. Pick a lighter color.");
  const apart = [1, 3, 5].map(
    (i) => parseInt(mainColor.slice(i, i + 2), 16) - parseInt(accentColor.slice(i, i + 2), 16),
  );
  if (Math.hypot(...apart) < 90) out.push("The 2 colors are almost the same. The buttons will not stand out.");
  return out;
}

/** The colors as CSS variables, for the box around the public website. */
export function websiteColors({ mainColor, accentColor }: Pick<WebsiteSettings, "mainColor" | "accentColor">) {
  return {
    "--sun": mainColor,
    "--on-sun": textOn(mainColor),
    "--brand": accentColor,
    "--on-brand": textOn(accentColor),
  } as Record<string, string>;
}
