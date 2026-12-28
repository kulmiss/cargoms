// The reports by email. Morning: yesterday. Weekly: last week, on Monday. Monthly: money and VAT, on day 1.
// The numbers come from the same place as the Reports page, and each person gets only what this person may see.
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import { dayKey, formatDayKey, monthOf, moveDay } from "@/lib/dates";
import { isOn } from "@/lib/features";
import { formatMoney, round2 } from "@/lib/money";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { many } from "@/lib/plural";
import { getSettings, type Settings } from "@/lib/settings";
import { localHour } from "@/modules/money-check/open-days";
import { SUMMARY_TZ } from "@/modules/outside-alerts/daily-summary";
import { reportsPdf, reportsXlsx } from "@/modules/reports/export";
import { buildReport, type Report, type ReportType } from "@/modules/reports/service";
import { emailReady } from "./config";
import { buttonTo, reportTable, type Part } from "./look";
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

const sum = (r: Report, key: string) => r.rows.filter((x) => !x._total).reduce((t, x) => t + (Number(x[key]) || 0), 0);

/** "12,000 ETB, 300 USD". The number and its currency stay on one line. */
function moneyText(r: Report, key: string) {
  const m = new Map<string, number>();
  for (const x of r.rows)
    if (!x._total) m.set(String(x.currency), round2((m.get(String(x.currency)) ?? 0) + Number(x[key] ?? 0)));
  return [...m].map(([c, n]) => formatMoney(n, c).replace(/ /g, "\u00a0")).join(", ") || "0";
}

/** What waits now (not yesterday). */
async function waitingNow(user: CurrentUser): Promise<string[]> {
  const dest = user.allBranches ? {} : { destBranchId: user.branchId ?? "__none__" };
  const [ready, tooLong, late, asks] = await Promise.all([
    db.shipment.count({ where: { status: "READY", ...dest } }),
    db.shipment.count({ where: { status: "READY", notPickedUpAt: { not: null }, ...dest } }),
    db.shipment.count({
      where: {
        status: { in: ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED"] },
        lateAlertAt: { not: null },
        ...(user.allBranches
          ? {}
          : { OR: [{ originBranchId: user.branchId ?? "__none__" }, { destBranchId: user.branchId ?? "__none__" }] }),
      },
    }),
    user.permissions.includes("requests.decide") ? db.ownerRequest.count({ where: { status: "WAITING" } }) : 0,
  ]);
  return [
    `${many(ready, "item")} ready to pick up${tooLong ? ` (${tooLong} for too long)` : ""}`,
    `${many(late, "item")} late`,
    ...(asks ? [`${many(asks, "question")} waiting for your yes or no (refunds and returns)`] : []),
  ];
}

const TYPES: Record<ReportKind, ReportType[]> = {
  morning: ["money", "items"],
  weekly: ["money", "items", "workers", "profit"],
  monthly: ["money", "branch_money", "vat"],
};

export type MadeReport = Pick<Mail, "subject" | "html" | "text" | "files">;

/** Makes one report for one person. outside = the accountant, who has no login. */
export async function makeReport(due: DueReport, user: CurrentUser, outside = false): Promise<MadeReport> {
  const s = await getSettings();
  const day = (k: string) => formatDayKey(k, s.calendar);
  const moneyOut = await isOn("money_out");
  const reports: Report[] = [];
  for (const type of TYPES[due.kind])
    if (type !== "branch_money" || moneyOut)
      reports.push(await buildReport(user, { type, from: due.from, to: due.to }));
  const get = (type: ReportType) => reports.find((r) => r.type === type)!;
  const place = user.allBranches ? "" : ` (${user.branchName})`;
  const parts: Part[] = [];
  let title: string;

  if (due.kind === "monthly") {
    title = `Money and VAT: ${monthOf(due.from, s.calendar).name}`;
    parts.push(
      { kind: "text", text: `From ${day(due.from)} to ${day(due.to)}. All branches.` },
      {
        kind: "numbers",
        list: [
          { label: "Money taken (refunds taken away)", value: moneyText(get("money"), "net") },
          { label: "VAT", value: moneyText(get("vat"), "vat") },
        ],
      },
    );
  } else {
    title =
      due.kind === "morning"
        ? `Morning report: ${day(due.from)}${place}`
        : `Weekly report: ${day(due.from)} to ${day(due.to)}${place}`;
    // The week before, to see if it goes up or down.
    const before = async (type: ReportType) =>
      due.kind === "weekly"
        ? buildReport(user, { type, from: moveDay(due.from, -7), to: moveDay(due.to, -7) })
        : undefined;
    const [items0, money0] = [await before("items"), await before("money")];
    const was = (text: string | undefined) => (text === undefined ? undefined : `The week before: ${text}`);
    const count = (key: string) => ({
      value: sum(get("items"), key).toLocaleString("en-US"),
      sub: was(items0 && sum(items0, key).toLocaleString("en-US")),
    });
    parts.push({
      kind: "numbers",
      list: [
        { label: "Items sent", ...count("sent") },
        { label: "Items arrived", ...count("arrived") },
        { label: "Items picked up", ...count("picked") },
        {
          label: "Money taken (refunds taken away)",
          value: moneyText(get("money"), "net"),
          sub: was(money0 && moneyText(money0, "net")),
        },
      ],
    });
    parts.push({ kind: "list", title: "Now", list: await waitingNow(user) });
  }

  const withFiles = outside || user.permissions.includes("reports.export");
  for (const r of reports) parts.push(reportTable(r, withFiles));
  if (withFiles) parts.push({ kind: "text", text: "The same tables are in the Excel file and in the PDF file." });
  if (!outside) parts.push(...buttonTo("Open the reports", "/reports"));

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
  return { subject: title, ...(await makePage(title, parts, outside ? "outside" : "normal")), files };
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
  for (const j of jobs) {
    if (done.has(keyOf(j))) continue;
    const same = [
      j.due.key,
      j.outside,
      j.user.allBranches ? "all" : j.user.branchId,
      j.user.permissions.includes("reports.export"),
      j.user.permissions.includes("requests.decide"),
    ].join("|");
    const mail = made.get(same) ?? (await makeReport(j.due, j.user, j.outside));
    made.set(same, mail);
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
  return n ? `${many(n, "report")} made` : "nothing new";
}
