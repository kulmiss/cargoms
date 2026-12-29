// The reports by email. Morning: yesterday. Weekly: last week, on Monday. Monthly: money and VAT, on day 1.
// The numbers come from the same place as the Reports page, and each person gets only what this person may see.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { dayKey, daysAgo, formatDayKey, monthOf, moveDay } from "@/lib/dates";
import { isOn } from "@/lib/features";
import { formatMoney, round2, toNum } from "@/lib/money";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { many } from "@/lib/plural";
import { getSettings, type Settings } from "@/lib/settings";
import { damageScope } from "@/modules/damage/service";
import { localHour } from "@/modules/money-check/open-days";
import { SUMMARY_TZ } from "@/modules/outside-alerts/daily-summary";
import { reportsPdf, reportsXlsx } from "@/modules/reports/export";
import { buildReport, type Report, type ReportType } from "@/modules/reports/service";
import { emailReady } from "./config";
import { buttonTo, type Change, type Part } from "./look";
import { makePage, peopleFor } from "./people";
import { queueEmail } from "./queue";
import type { Mail } from "./smtp";

export const REPORT_HOUR = 7;
type ReportKind = "morning" | "weekly" | "monthly";
export type DueReport = { kind: ReportKind; key: string; from: string; to: string };

/**
 * Which reports are due now? The computer can be off at 7:00. So a report also comes later: the morning report on the
 * same day, the weekly one until Wednesday, the monthly one until day 5. Not later: then nobody waits for it.
 */
export function dueReports(now: Date, timeZone: string, calendar: Settings["calendar"]): DueReport[] {
  if (localHour(timeZone, now) < REPORT_HOUR) return [];
  const today = dayKey(now, timeZone);
  const yesterday = moveDay(today, -1);
  const out: DueReport[] = [{ kind: "morning", key: `morning:${today}`, from: yesterday, to: yesterday }];
  const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  if (sinceMonday <= 2) {
    const monday = moveDay(today, -sinceMonday);
    out.push({ kind: "weekly", key: `weekly:${monday}`, from: moveDay(monday, -7), to: moveDay(monday, -1) });
  }
  // The month of the company: with the Ethiopian calendar it starts on another day.
  const { day } = monthOf(today, calendar);
  if (day <= 5) {
    const first = moveDay(today, 1 - day);
    const last = moveDay(first, -1);
    out.push({
      kind: "monthly",
      key: `monthly:${first}`,
      from: moveDay(last, 1 - monthOf(last, calendar).day),
      to: last,
    });
  }
  return out;
}

const TYPES: Record<ReportKind, ReportType[]> = {
  morning: ["money", "items"],
  weekly: ["money", "items", "workers", "profit"],
  monthly: ["money", "branch_money", "vat"],
};

/** The days before, to see if it goes up or down: the day before, the week before, or the month before. */
function daysBefore(due: DueReport, calendar: Settings["calendar"]) {
  const to = moveDay(due.from, -1);
  if (due.kind === "monthly") return { from: moveDay(to, 1 - monthOf(to, calendar).day), to, name: "the month before" };
  return due.kind === "weekly"
    ? { from: moveDay(due.from, -7), to, name: "the week before" }
    : { from: to, to, name: "the day before" };
}

/** "12% more than the day before". A small number is counted ("4 more"), money is in percent. */
export function changeText(now: number, before: number, name: string, how: "count" | "percent"): Change {
  const diff = round2(now - before);
  if (!diff) return { tone: "same", text: how === "count" ? "Same" : `Same as ${name}` };
  const word = diff > 0 ? "more" : "less";
  const tone = diff > 0 ? "good" : "bad";
  const sign = diff > 0 ? "\u25b2" : "\u25bc";
  if (how === "count") return { tone, text: `${sign} ${Math.abs(diff).toLocaleString("en-US")} ${word}` };
  // From nothing, or from almost nothing, a percent says nothing ("4,000% more").
  const percent = Math.round((Math.abs(diff) / Math.abs(before)) * 100);
  if (before <= 0 || percent > 500) return { tone, text: `${sign} ${diff > 0 ? "More" : "Less"} than ${name}` };
  return { tone, text: `${sign} ${percent < 1 ? "A little" : `${percent}%`} ${word} than ${name}` };
}

const rowsOf = (r: Report) => r.rows.filter((x) => !x._total);
const sum = (r: Report, key: string) => rowsOf(r).reduce((t, x) => t + (Number(x[key]) || 0), 0);
/** The sum for each currency. */
function byCurrency(rows: Report["rows"], key: string) {
  const m = new Map<string, number>();
  for (const x of rows) m.set(String(x.currency), round2((m.get(String(x.currency)) ?? 0) + Number(x[key] ?? 0)));
  return m;
}
/** The number and its currency stay on one line. */
const show = (n: number, currency: string) => formatMoney(n, currency).replace(/ /g, "\u00a0");
const inOrder = (m: Map<string, number>, main: string) =>
  [...m].sort(([a], [b]) => Number(b === main) - Number(a === main) || a.localeCompare(b));
const showAll = (m: Map<string, number>, main: string) => inOrder(m, main).map(([c, n]) => show(n, c));

/** What waits for this person now (not yesterday). The most important is first. */
async function waitingNow(user: CurrentUser): Promise<Part> {
  const b = user.branchId ?? "__none__";
  const all = user.allBranches;
  const lateWhere = {
    status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] },
    lateAlertAt: { not: null },
    ...(all ? {} : { OR: [{ originBranchId: b }, { destBranchId: b }] }),
  } satisfies Prisma.ShipmentWhereInput;
  const decides = user.permissions.includes("requests.decide") && (await isOn("requests"));
  const [asks, late, oldest, tooLong, damage] = await Promise.all([
    decides
      ? db.ownerRequest.groupBy({
          by: ["type"],
          where: { status: "WAITING", ...(all ? {} : { branchId: b }) },
          _count: true,
        })
      : [],
    db.shipment.count({ where: lateWhere }),
    db.shipment.findFirst({
      where: lateWhere,
      orderBy: { createdAt: "asc" },
      select: { code: true, createdAt: true },
    }),
    // For who answers questions, these items are in the questions already.
    decides
      ? 0
      : db.shipment.count({
          where: { status: "READY", notPickedUpAt: { not: null }, ...(all ? {} : { destBranchId: b }) },
        }),
    user.permissions.includes("damage.decide") && (await isOn("damage"))
      ? db.damageReport.count({ where: { AND: [damageScope(user), { status: "WAITING" }] } })
      : 0,
  ]);
  const n = (type: string) => asks.find((a) => a.type === type)?._count ?? 0;
  const kinds = [
    n("REFUND") && many(n("REFUND"), "refund"),
    n("RETURN") && many(n("RETURN"), "return"),
    n("NOT_PICKED_UP") && `${many(n("NOT_PICKED_UP"), "item")} not picked up`,
  ].filter(Boolean);
  const questions = asks.reduce((t, a) => t + a._count, 0);
  const word = (count: number, one: string, more: string) => (count === 1 ? one : more);
  const list = [
    {
      count: questions,
      label: word(questions, "question waits for your yes or no", "questions wait for your yes or no"),
      sub: kinds.join(", "),
    },
    {
      count: late,
      label: word(late, "item is late", "items are late"),
      sub: oldest
        ? `The oldest: ${oldest.code}, saved ${many(daysAgo(oldest.createdAt, user.timeZone), "day")} ago`
        : undefined,
    },
    {
      count: tooLong,
      label: word(tooLong, "item waits too long for pick up", "items wait too long for pick up"),
    },
    {
      count: damage,
      label: word(damage, "damage report waits for an answer", "damage reports wait for an answer"),
    },
  ].filter((x) => x.count > 0);
  return list.length
    ? { kind: "todo", title: "Needs you now", list }
    : { kind: "note", tone: "ok", text: "All good. Nothing waits for you." };
}

/** Money of 7 days in one currency, for the bars. */
async function moneyDays(user: CurrentUser, to: string, currency: string, on: (day: string) => boolean): Promise<Part> {
  const days = Array.from({ length: 7 }, (_, i) => moveDay(to, i - 6));
  const rows = await db.payment.groupBy({
    by: ["dayKey"],
    where: {
      dayKey: { gte: days[0], lte: to },
      currency,
      ...(user.allBranches ? {} : { branchId: user.branchId ?? "__none__" }),
    },
    _sum: { amount: true },
  });
  return {
    kind: "bars",
    title: `Money each day (${currency})`,
    list: days.map((d) => ({
      label: weekday(d, "short"),
      value: round2(toNum(rows.find((r) => r.dayKey === d)?._sum.amount)),
      on: on(d),
    })),
  };
}

const weekday = (day: string, weekday: "short" | "long") =>
  new Intl.DateTimeFormat("en-US", { weekday, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** More lines make the email long and slow. The rest is in the files. */
const MAX_LINES = 12;
/** Exported for the tests. */
export function linesPart(title: string, list: LinesPart["list"], withFiles: boolean, total?: string[]): LinesPart {
  const left = list.length - MAX_LINES;
  return {
    kind: "lines",
    title,
    list: list.slice(0, MAX_LINES),
    // One line needs no total.
    total: list.length > 1 ? total : undefined,
    more: left > 0 ? `${left} more ${withFiles ? "in the files" : "in the system, under Reports"}.` : undefined,
  };
}
type LinesPart = Extract<Part, { kind: "lines" }>;

/** One line for each branch: the money, and what the branch did. The branch with the most money is first. */
function branchLines(
  moneyRows: Report["rows"],
  main: string,
  subs: Map<string, string>,
): { name: string; sub?: string; values: string[] }[] {
  const names = [...new Set([...moneyRows.map((r) => String(r.branch)), ...subs.keys()])];
  return names
    .map((name) => ({
      name,
      money: byCurrency(
        moneyRows.filter((r) => r.branch === name),
        "net",
      ),
    }))
    .sort((a, b) => {
      const x = (v: typeof a) => v.money.get(main) ?? -Infinity;
      return (x(a) === x(b) ? 0 : x(b) - x(a)) || a.name.localeCompare(b.name);
    })
    .map(({ name, money }) => ({
      name,
      sub: subs.get(name),
      values: money.size ? showAll(money, main) : [show(0, main)],
    }));
}

export type MadeReport = Pick<Mail, "subject" | "html" | "text" | "files">;

/** Makes one report for one person. outside = the accountant, who has no login. */
export async function makeReport(due: DueReport, user: CurrentUser, outside = false): Promise<MadeReport> {
  const s = await getSettings();
  const day = (k: string) => formatDayKey(k, s.calendar);
  const moneyOut = await isOn("money_out");
  const build = (type: ReportType, d: { from: string; to: string } = due) =>
    buildReport(user, { type, from: d.from, to: d.to });
  const reports: Report[] = [];
  for (const type of TYPES[due.kind]) if (type !== "branch_money" || moneyOut) reports.push(await build(type));
  const get = (type: ReportType) => reports.find((r) => r.type === type);
  const withFiles = outside || user.permissions.includes("reports.export");
  const place = user.allBranches ? "" : ` (${user.branchName})`;
  const before = daysBefore(due, s.calendar);

  const money = get("money")!;
  const was = byCurrency(rowsOf(await build("money", before)), "net");
  const now = byCurrency(rowsOf(money), "net");
  // The big number is in the currency with the most payments. (Two currencies are never added together.)
  const used = byCurrency(rowsOf(money), "count");
  const main =
    [...used].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0]?.[0] ??
    [...was.keys()][0] ??
    user.currencies[0] ??
    "ETB";
  if (!now.has(main)) now.set(main, 0);
  const net = inOrder(now, main).map(([c, n]) => ({
    value: show(n, c),
    change: changeText(n, was.get(c) ?? 0, before.name, "percent"),
  }));
  const refunds = new Map([...byCurrency(rowsOf(money), "refunds")].filter(([, n]) => n > 0));

  const over = { morning: "Morning report", weekly: "Weekly report", monthly: "Money and VAT" }[due.kind];
  const title =
    due.kind === "monthly"
      ? monthOf(due.from, s.calendar).name
      : due.kind === "weekly"
        ? `${day(due.from)} to ${day(due.to)}`
        : `${weekday(due.from, "long")}, ${day(due.from)}`;
  const parts: Part[] = [];
  const hero: Part = {
    kind: "hero",
    label: refunds.size ? "Money taken (refunds taken away)" : "Money taken",
    ...net[0],
    more: net.slice(1),
  };
  let preview = net.map((n) => n.value).join(", ");

  if (due.kind === "monthly") {
    if (user.allBranches) parts.push({ kind: "text", text: `${day(due.from)} to ${day(due.to)}, all branches.` });
    parts.push(hero);
    const vat = byCurrency(rowsOf(get("vat")!), "vat");
    const left = get("branch_money");
    const facts: [string, string][] = [["VAT", showAll(vat, main).join(", ") || "0"]];
    if (refunds.size) facts.push(["Refunds given back", showAll(refunds, main).join(", ")]);
    if (left)
      for (const [label, key] of [
        ["Costs", "cost"],
        ["Taken to the bank", "bank"],
        ["Left at the branches", "left"],
      ])
        facts.push([label, showAll(byCurrency(rowsOf(left), key), main).join(", ") || "0"]);
    parts.push({ kind: "facts", title: "This month", list: facts });
    preview += `. VAT: ${facts[0][1]}`;
    if (vat.size > 1 || rowsOf(get("vat")!).length > 1)
      parts.push(
        linesPart(
          "VAT",
          rowsOf(get("vat")!).map((r) => ({
            name: `${String(r.country)}, ${String(r.percent)}%`,
            sub: many(Number(r.items), "item"),
            values: [show(Number(r.vat), String(r.currency))],
          })),
          withFiles,
        ),
      );
    parts.push(linesPart("Branches", branchLines(rowsOf(money), main, new Map()), withFiles, showAll(now, main)));
  } else {
    const items = get("items")!;
    const itemsWas = await build("items", before);
    const stat = (label: string, key: string) => ({
      label,
      value: sum(items, key).toLocaleString("en-US"),
      change: changeText(sum(items, key), sum(itemsWas, key), before.name, "count"),
    });
    preview += `. ${many(sum(items, "sent"), "item")} sent`;
    const waits = await waitingNow(user);
    if (waits.kind === "todo")
      preview = `${many(
        waits.list.reduce((n, t) => n + t.count, 0),
        "thing",
      )} to look at. ${preview}`;
    parts.push(waits, hero);
    parts.push({
      kind: "stats",
      list: [stat("Items sent", "sent"), stat("Arrived", "arrived"), stat("Picked up", "picked")],
    });
    parts.push(await moneyDays(user, due.to, main, (d) => due.kind === "morning" && d === due.to));
    const subs = new Map(
      rowsOf(items).map((r) => [
        String(r.branch),
        [
          `${Number(r.sent)} sent, ${Number(r.arrived)} arrived, ${Number(r.picked)} picked up`,
          ...(Number(r.cancelled) ? [`${Number(r.cancelled)} cancelled`] : []),
        ].join(", "),
      ]),
    );
    if (user.allBranches)
      parts.push(linesPart("Branches", branchLines(rowsOf(money), main, subs), withFiles, showAll(now, main)));
    if (refunds.size) parts.push({ kind: "facts", list: [["Refunds given back", showAll(refunds, main).join(", ")]] });
    const profit = get("profit");
    if (profit) {
      if (profit.warning) parts.push({ kind: "note", tone: "warn", text: profit.warning });
      const best = rowsOf(profit).slice(0, 5);
      if (best.length)
        parts.push({
          kind: "lines",
          title: "Best routes (profit)",
          list: best.map((r) => ({
            name: String(r.route),
            sub: many(Number(r.items), "item"),
            values: [show(Number(r.profit), String(r.currency))],
          })),
        });
    }
    const workers = get("workers");
    if (workers) {
      const best = rowsOf(workers)
        .filter((r) => Number(r.items) > 0)
        .sort((a, b) => Number(b.items) - Number(a.items))
        .slice(0, 5);
      if (best.length)
        parts.push({
          kind: "lines",
          title: "Most items saved",
          list: best.map((r) => ({
            name: String(r.worker),
            sub: String(r.branch),
            values: [many(Number(r.items), "item")],
          })),
        });
    }
  }

  if (withFiles) parts.push({ kind: "text", text: "All details are in the Excel file and in the PDF file." });
  if (!outside) parts.push(...buttonTo(`Open ${s.branding.name}`, "/reports"));

  const name = `${due.kind}-${due.from}${due.to === due.from ? "" : `-to-${due.to}`}`;
  const files = withFiles
    ? [
        {
          name: `${name}.xlsx`,
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          data: await reportsXlsx(reports, s.branding.name, s.calendar),
        },
        { name: `${name}.pdf`, type: "application/pdf", data: await reportsPdf(reports, s.branding.name, s.calendar) },
      ]
    : undefined;
  return {
    subject: `${over}: ${due.kind === "morning" ? day(due.from) : title}${place}`,
    ...(await makePage(title, parts, outside ? "outside" : "normal", { over: over + place, preview })),
    files,
  };
}

/** The accountant has no login. This is the same as the owner sees in the money and VAT reports. */
const ACCOUNTANT: CurrentUser = {
  id: "accountant",
  name: "Accountant",
  phone: "",
  roleId: "",
  roleName: "",
  roleKey: null,
  isSuperAdmin: false,
  allBranches: true,
  permissions: ALL_PERMISSIONS,
  branchId: null,
  branchName: null,
  cityId: null,
  countryId: null,
  timeZone: SUMMARY_TZ,
  currencies: [],
  prefs: {},
  sessionId: "",
  app: false,
};

/** The job. It looks every 5 minutes, and each report goes to each person one time. */
export async function emailReports(now = new Date()) {
  if (!(await emailReady())) return "off";
  if (!(await isOn("reports"))) return "reports are off";
  const s = await getSettings();
  const jobs: { due: DueReport; user: CurrentUser; to: string; outside: boolean }[] = [];
  for (const kind of ["morning", "weekly", "monthly"] as const)
    for (const p of await peopleFor(kind)) {
      const due = dueReports(now, p.user.timeZone, s.calendar).find((d) => d.kind === kind);
      if (due) jobs.push({ due, user: p.user, to: p.email, outside: false });
    }
  const monthly = dueReports(now, SUMMARY_TZ, s.calendar).find((d) => d.kind === "monthly");
  if (monthly && s.accountantEmail) jobs.push({ due: monthly, user: ACCOUNTANT, to: s.accountantEmail, outside: true });

  const keyOf = (j: (typeof jobs)[number]) => `${j.due.key}:${j.user.id}`;
  const done = new Set(
    (await db.emailLog.findMany({ where: { key: { in: jobs.map(keyOf) } }, select: { key: true } })).map((r) => r.key),
  );
  // People who see the same thing get the same report: it is made one time.
  const made = new Map<string, MadeReport>();
  let n = 0;
  let failed = 0;
  for (const j of jobs) {
    if (done.has(keyOf(j))) continue;
    const same = [
      j.due.key,
      j.outside,
      j.user.allBranches ? "all" : j.user.branchId,
      j.user.permissions.includes("reports.export"),
      j.user.permissions.includes("requests.decide"),
      j.user.permissions.includes("damage.decide"),
      j.user.timeZone,
      j.user.currencies.join(),
    ].join("|");
    let mail = made.get(same);
    if (!mail) {
      try {
        mail = await makeReport(j.due, j.user, j.outside);
      } catch (e) {
        // Before, one report that could not be made stopped the reports of everybody after it.
        console.error(`Report by email (${j.due.kind})`, e);
        failed++;
        continue;
      }
      made.set(same, mail);
    }
    if (
      await queueEmail({
        kind: j.due.kind,
        key: keyOf(j),
        to: j.to,
        userId: j.outside ? undefined : j.user.id,
        ...mail,
      })
    )
      n++;
  }
  return `${n ? `${many(n, "report")} made` : "nothing new"}${failed ? `, ${failed} could not be made` : ""}`;
}
