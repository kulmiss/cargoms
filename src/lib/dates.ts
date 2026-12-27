// Dates and times. Each country has its own time zone.
// The owner can choose normal (Gregorian) or Ethiopian calendar dates.

export type Calendar = "gregorian" | "ethiopian";

// Speed: making a date formatter is slow (much slower than using it), and lists show many dates.
// So each one is made once for each time zone, and kept.
const kept = new Map<string, Intl.DateTimeFormat>();
function formatter(locale: string, timeZone: string, opts: Intl.DateTimeFormatOptions) {
  const key = `${locale}|${timeZone}`;
  let f = kept.get(key);
  if (!f) kept.set(key, (f = new Intl.DateTimeFormat(locale, { timeZone, ...opts })));
  return f;
}

/** The date (YYYY-MM-DD) in a time zone. */
export function dayKey(d: Date, timeZone: string) {
  return formatter("en-CA", timeZone, { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function gregorianToJdn(y: number, m: number, d: number) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return (
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  );
}

export const ETH_MONTHS = [
  "Meskerem",
  "Tikimt",
  "Hidar",
  "Tahsas",
  "Tir",
  "Yekatit",
  "Megabit",
  "Miyazya",
  "Ginbot",
  "Sene",
  "Hamle",
  "Nehase",
  "Pagume",
];

export function toEthiopian(y: number, m: number, d: number) {
  const jdn = gregorianToJdn(y, m, d);
  const r = (jdn - 1723856) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year = 4 * Math.floor((jdn - 1723856) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  return { year, month: Math.floor(n / 30) + 1, day: (n % 30) + 1 };
}

function parts(d: Date, timeZone: string) {
  const f = formatter("en-GB", timeZone, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const o = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return { y: +o.year, m: +o.month, d: +o.day, time: `${o.hour}:${o.minute}` };
}

const G_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(
  input: Date | string | null | undefined,
  opts: { timeZone?: string; calendar?: Calendar; time?: boolean } = {},
) {
  if (!input) return "";
  const d = typeof input === "string" ? new Date(input) : input;
  const tz = opts.timeZone || "Africa/Addis_Ababa";
  const p = parts(d, tz);
  let s: string;
  if (opts.calendar === "ethiopian") {
    const e = toEthiopian(p.y, p.m, p.d);
    s = `${e.day} ${ETH_MONTHS[e.month - 1]} ${e.year}`;
  } else {
    s = `${p.d} ${G_MONTHS[p.m - 1]} ${p.y}`;
  }
  return opts.time ? `${s}, ${p.time}` : s;
}

/** How many days ago this was, by the calendar of the time zone. 0 = today, 1 = yesterday. */
export function daysAgo(input: Date | string, timeZone: string, now = new Date()) {
  const day = (d: Date) => Date.parse(dayKey(d, timeZone) + "T00:00:00Z");
  return Math.round((day(now) - day(new Date(input))) / 864e5);
}

/** Like formatDate, but easier to read: "Today, 09:56", "Yesterday, 18:33". Older (or later) days show the date. */
export function formatWhen(
  input: Date | string | null | undefined,
  opts: { timeZone?: string; calendar?: Calendar; time?: boolean } = {},
  now = new Date(),
) {
  if (!input) return "";
  const tz = opts.timeZone || "Africa/Addis_Ababa";
  const ago = daysAgo(input, tz, now);
  if (ago !== 0 && ago !== 1) return formatDate(input, opts);
  const word = ago ? "Yesterday" : "Today";
  return opts.time ? `${word}, ${parts(new Date(input), tz).time}` : word;
}

/**
 * A day as text: "2026-12-24" -> "24 Dec 2026". A month: "2026-12" -> "Dec 2026". Any other text comes back as it is.
 * An Ethiopian month starts on another day, so there a month shows its first and last day:
 * "22 Hidar to 22 Tahsas 2019".
 */
export function formatDayKey(key: string, calendar?: Calendar) {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(key);
  if (!m || +m[2] < 1 || +m[2] > 12) return key;
  if (!m[3]) {
    if (calendar !== "ethiopian") return `${G_MONTHS[+m[2] - 1]} ${m[1]}`;
    const a = toEthiopian(+m[1], +m[2], 1);
    const b = toEthiopian(+m[1], +m[2], new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate());
    const day = (x: typeof a) => `${x.day} ${ETH_MONTHS[x.month - 1]}`;
    return `${day(a)}${a.year === b.year ? "" : ` ${a.year}`} to ${day(b)} ${b.year}`;
  }
  return formatDate(`${key}T12:00:00Z`, { timeZone: "UTC", calendar });
}

export function hoursBetween(a: Date, b: Date) {
  return (b.getTime() - a.getTime()) / 36e5;
}

/** Minutes the time zone is ahead of UTC, right now. */
export function tzOffsetMinutes(timeZone: string, at = new Date()) {
  const local = new Date(at.toLocaleString("en-US", { timeZone }));
  const utc = new Date(at.toLocaleString("en-US", { timeZone: "UTC" }));
  return Math.round((local.getTime() - utc.getTime()) / 60000);
}

/** The moment the local day started in this time zone. */
export function startOfLocalDay(timeZone: string, at = new Date()) {
  return localDayStart(dayKey(at, timeZone), timeZone);
}

/**
 * The first moment of a day like 2026-12-24 in this time zone. The end of a day is the start of the next one, not
 * 24 hours later: where the clocks change (Europe, Egypt, Australia...), one day a year has 23 hours and one has 25.
 */
export function localDayStart(key: string, timeZone: string) {
  const utc = Date.parse(`${key}T00:00:00Z`);
  // The clock of the day before and of the day after. On most days they are the same.
  const [a, b] = [-864e5, 864e5].map((ms) => utc - tzOffsetMinutes(timeZone, new Date(utc + ms)) * 60_000);
  const first = new Date(Math.min(a, b));
  return dayKey(first, timeZone) === key ? first : new Date(Math.max(a, b));
}

/** For two date boxes ("From" and "To", like 2026-12-24): the text to show when they are the wrong way round. */
export function datesProblem(from: string, to: string) {
  return from && to && from > to ? "This is before the From date. Please change one of them." : null;
}

/** The day some days later (or before) a day like 2026-12-24. */
export const moveDay = (key: string, days: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);

/** The month of a day in the calendar of the company: "Dec 2026" or "Tahsas 2019". sort = the same, to put months in order. */
export function monthOf(key: string, calendar?: Calendar) {
  const [y, m, d] = key.split("-").map(Number);
  const e = calendar === "ethiopian" ? toEthiopian(y, m, d) : { year: y, month: m, day: d };
  const names = calendar === "ethiopian" ? ETH_MONTHS : G_MONTHS;
  return { name: `${names[e.month - 1]} ${e.year}`, sort: e.year * 100 + e.month, day: e.day };
}

/** Whole months around two days: the first day of the first month, and the last day of the last month. */
export function wholeMonths(from: string, to: string, calendar?: Calendar) {
  const start = moveDay(from, 1 - monthOf(from, calendar).day);
  let end = to;
  // No month has more than 31 days. The limit also stops a day we cannot read from going on for ever.
  for (let i = 0; i < 31 && monthOf(moveDay(end, 1), calendar).day !== 1; i++) end = moveDay(end, 1);
  return { from: start, to: end };
}
