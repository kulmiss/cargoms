// The alerts by email. Nothing here may stop the work of a person: an email that cannot be made is only written down.
import { createHash } from "crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { newToken } from "@/lib/auth";
import { formatDate, formatDayKey } from "@/lib/dates";
import { deviceName } from "@/lib/device";
import { formatMoney, toNum } from "@/lib/money";
import { needsTwoStepRole } from "@/lib/permissions";
import { many } from "@/lib/plural";
import { getSettings } from "@/lib/settings";
import { SUMMARY_TZ } from "@/modules/outside-alerts/daily-summary";
import type { Problem } from "@/modules/outside-alerts/problems";
import { emailReady, getEmailConfig } from "./config";
import { kindsFor } from "./kinds";
import { buttonTo, type Part } from "./look";
import { makePage, peopleFor, tellPeople, type Person } from "./people";
import { queueEmail } from "./queue";
import { openMailer } from "./smtp";

/** Runs next to the work of the person, who does not wait for it. */
const quietly = (what: string, job: () => Promise<unknown>) =>
  void (async () => {
    if (await emailReady()) await job();
  })().catch((e) => console.error(`Email about ${what} could not be made`, e));

/** A branch asks to give money back: the owner says yes or no. */
export const emailRefund = (requestId: string) =>
  quietly("a refund", async () => {
    const r = await db.ownerRequest.findUnique({
      where: { id: requestId },
      include: { shipment: { select: { code: true, currency: true } } },
    });
    if (!r || r.type !== "REFUND" || r.status !== "WAITING") return;
    const branch = await db.branch.findUnique({ where: { id: r.branchId }, select: { name: true } });
    const amount = formatMoney(toNum(r.amount), r.shipment.currency);
    await tellPeople(await peopleFor("refund"), {
      kind: "refund",
      key: `refund:${r.id}`,
      subject: `Refund waits for your answer: ${r.shipment.code}`,
      title: `Give back ${amount}?`,
      parts: [
        {
          kind: "facts",
          list: [
            ["Item", r.shipment.code],
            ["Money to give back", amount],
            ["Branch", branch?.name ?? "-"],
            ["Asked by", r.askedByName],
            ["Reason", r.reason],
          ],
        },
        { kind: "text", text: "Please open the system and say yes or no." },
        ...buttonTo("Answer now", `/requests?answer=${r.id}`),
      ],
    });
  });

/** The counted money of a branch is not the same as in the system. */
export const emailMoneyDiff = (p: {
  branchId: string;
  branchName: string;
  day: string;
  diffs: string[];
  note: string;
  by: string;
}) =>
  quietly("a money difference", async () => {
    const day = formatDayKey(p.day, (await getSettings()).calendar);
    await tellPeople(await peopleFor("money_diff", p.branchId), {
      kind: "money_diff",
      key: `money_diff:${p.branchId}:${p.day}`,
      subject: `Money is not right at ${p.branchName}, ${day}`,
      title: `Money is not right at ${p.branchName}`,
      parts: [
        { kind: "text", text: `The money of ${day} was counted. It is not the same as in the system.` },
        { kind: "list", title: "The difference (minus = money is missing)", list: p.diffs },
        { kind: "facts", list: [["Counted by", p.by], ...(p.note ? [["Note", p.note] as [string, string]] : [])] },
        ...buttonTo("Open the money check", `/money-check?branchId=${p.branchId}&day=${p.day}`),
      ],
    });
  });

/** The morning after: these branches did not confirm their money. */
export const emailMoneyOpen = (late: { id: string; name: string; days: string[] }[], today: string) =>
  quietly("a money check", async () => {
    const { calendar } = await getSettings();
    const people = await peopleFor("money_open");
    const line = (b: (typeof late)[number]) => `${b.name}: ${b.days.map((d) => formatDayKey(d, calendar)).join(", ")}`;
    const send = (to: Person[], list: typeof late, key: string) => {
      const title =
        list.length === 1
          ? `${list[0].name} did not confirm its money`
          : `${many(list.length, "branch", "branches")} did not confirm their money`;
      return tellPeople(to, {
        kind: "money_open",
        key,
        subject: title,
        title,
        parts: [
          { kind: "list", title: "These days are still open", list: list.map(line) },
          { kind: "text", text: "Please count the money and press Confirm." },
          ...buttonTo("Open the money check", `/money-check?branchId=${list[0].id}&day=${list[0].days[0]}`),
        ],
      });
    };
    await send(
      people.filter((p) => p.user.allBranches),
      late,
      `money_open:all:${late[0].id}:${today}`,
    );
    for (const b of late)
      await send(
        people.filter((p) => !p.user.allBranches && p.user.branchId === b.id),
        [b],
        `money_open:${b.id}:${today}`,
      );
  });

const g = globalThis as unknown as { __cmsEmailAdmins?: string[] };

/** Read on every good check, so it is known when the database stops. */
export async function rememberAdmins() {
  if (await emailReady()) g.__cmsEmailAdmins = (await peopleFor("system")).map((p) => p.email);
}

/**
 * Something important does not work, or works again. Only for the super admin. dbOk = false: the list of emails is in
 * the database, so this one goes out straight away. Gives true when an email was sent or waits to be sent.
 */
export async function emailProblem(p: Pick<Problem, "key" | "title" | "help"> & { isFixed?: boolean }, dbOk: boolean) {
  if (!(await emailReady())) return false;
  const subject = p.isFixed ? `Fixed now: ${p.title}` : `Problem: ${p.title}`;
  const parts: Part[] = [
    { kind: "note", tone: p.isFixed ? "ok" : "danger", text: p.help },
    ...buttonTo("Open Watchdog", "/watchdog"),
  ];
  if (dbOk)
    return (
      (await tellPeople(await peopleFor("system"), {
        kind: "system",
        key: `system:${p.key}:${p.isFixed ? "fixed" : "problem"}:${Date.now()}`,
        subject,
        title: p.isFixed ? "It works again" : p.title,
        parts,
      })) > 0
    );
  const page = await makePage(p.title, parts, "always").catch(() => null);
  const mailer = openMailer(await getEmailConfig());
  let sent = false;
  try {
    for (const to of g.__cmsEmailAdmins ?? [])
      if (!(await mailer.send({ to, subject, html: page?.html ?? "", text: page?.text ?? `${p.title}\n${p.help}` })))
        sent = true;
  } finally {
    mailer.close();
  }
  return sent;
}

/** The job: a new version of the system is ready to install. One email for each version. */
export async function emailNewVersion() {
  if (!(await emailReady())) return "off";
  const { newVersion } = await import("@/modules/system/service");
  const v = await newVersion();
  if (!v) return "no new version";
  const n = await tellPeople(await peopleFor("version"), {
    kind: "version",
    key: `version:${v.id}`,
    subject: "A new version of the system is ready",
    title: "A new version is ready",
    parts: [
      ...(v.news.length ? [{ kind: "list" as const, title: "What is new", list: v.news }] : []),
      { kind: "text", text: "Open Update and backup in the system, and press Update now. A backup is made first." },
      ...buttonTo("Open Update and backup", "/system"),
    ],
  });
  return n ? `${n} told` : "already told";
}

const DEVICE_COOKIE = "cms_device";
const hashDevice = (t: string) => createHash("sha256").update(`device:${t}`).digest("hex");

/**
 * After a good login of an owner or super admin: is this browser new for this person? Then an email goes out.
 * A browser is known by its own cookie (a long random text), not by its name: every Chrome has the same name.
 * This never stops a login.
 */
export async function checkDevice(
  u: { id: string; role: { isSuperAdmin: boolean; allBranches: boolean } },
  req: Request,
  ip: string,
  app: boolean,
) {
  if (!needsTwoStepRole(u.role) || process.env.DEMO_MODE === "true") return;
  try {
    const agent = req.headers.get("user-agent") ?? "";
    let token = `app:${agent}`;
    if (!app) {
      const jar = await cookies();
      const old = jar.get(DEVICE_COOKIE)?.value;
      token = old && /^[\w-]{43}$/.test(old) ? old : newToken();
      jar.set(DEVICE_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: (process.env.APP_URL ?? "").startsWith("https://"),
        path: "/",
        maxAge: 400 * 24 * 60 * 60, // browsers keep a cookie 400 days at most
      });
    }
    const tokenHash = hashDevice(token);
    const known = await db.knownDevice.updateMany({ where: { userId: u.id, tokenHash }, data: { lastAt: new Date() } });
    if (known.count) return;
    const { id } = await db.knownDevice.create({ data: { userId: u.id, tokenHash } });
    quietly("a new device", async () => {
      const me = (await peopleFor("login")).filter((p) => p.id === u.id);
      const when = formatDate(new Date(), {
        timeZone: SUMMARY_TZ,
        calendar: (await getSettings()).calendar,
        time: true,
      });
      await tellPeople(me, {
        kind: "login",
        key: `login:${id}`,
        subject: "New login to your account",
        title: "Someone logged in to your account from a new device",
        parts: [
          {
            kind: "facts",
            list: [
              ["Device", app ? "Driver app on a phone" : deviceName(agent)],
              ["When", `${when} (Ethiopia time)`],
              ...(ip ? [["Internet address", ip] as [string, string]] : []),
            ],
          },
          { kind: "text", text: "Was it you? Then you do not need to do anything." },
          {
            kind: "note",
            tone: "warn",
            text: "Was it not you? Change your password now. Then open Workers, find your name, and press Log out of all devices.",
          },
        ],
      });
    });
  } catch (e) {
    console.error("The device could not be checked", e);
  }
}

/** The email address of a person is new or gone. The new address gets a hello (so you see that it works), the old one a goodbye. */
export const emailAddressChanged = (userId: string, before: string | null) =>
  quietly("a new address", async () => {
    const u = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { role: true } });
    if (u.email === before) return;
    // Nobody can use this to write to many strangers.
    const recent = await db.emailLog.count({
      where: { kind: "ADDRESS", userId, createdAt: { gte: new Date(Date.now() - 36e5) } },
    });
    if (recent >= 6) return;
    const send = async (to: string, title: string, parts: Part[]) =>
      queueEmail({ kind: "ADDRESS", to, userId, subject: title, ...(await makePage(title, parts, "always")) });
    const kinds = kindsFor(u.role).filter((k) => k.always || !u.emailOff.includes(k.key));
    if (u.email && u.active && kinds.length)
      await send(u.email, "This address now gets emails from the system", [
        { kind: "text", text: `Hello ${u.name}. From now on, these emails come here:` },
        { kind: "list", list: kinds.map((k) => k.label) },
        { kind: "text", text: 'You can change it in the system: open the menu with your name, then "My emails".' },
      ]);
    if (before)
      await send(before, "This address gets no more emails from the system", [
        { kind: "text", text: `The email address of ${u.name} was ${u.email ? "changed" : "removed"}.` },
        { kind: "note", tone: "warn", text: "Did you not ask for this? Please tell your company now." },
      ]);
  });

/** The owner typed the address of the accountant. */
export const emailAccountant = (to: string) =>
  quietly("the accountant", async () => {
    const title = "You will get the monthly money and VAT report";
    await queueEmail({
      kind: "ADDRESS",
      to,
      subject: title,
      ...(await makePage(
        title,
        [{ kind: "text", text: "It comes on the first day of each month, with an Excel file and a PDF file." }],
        "outside",
      )),
    });
  });
