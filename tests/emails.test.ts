// Emails: who gets what, when a report is due, how an email looks, and the easy words for errors. No database.
import { describe, expect, it } from "vitest";
import { EMAIL_KINDS, kindsFor } from "@/modules/email/kinds";
import { buttonTo, LOGO_ID, makeEmail, type Part } from "@/modules/email/look";
import { providerOf } from "@/modules/email/providers";
import { changeText, dueReports, linesPart } from "@/modules/email/reports";
import { mailProblem } from "@/modules/email/smtp";
import { READY_ROLES } from "@/lib/permissions";

const role = (key: string) => {
  const r = READY_ROLES.find((x) => x.key === key)!;
  return { isSuperAdmin: !!r.isSuperAdmin, allBranches: !!r.allBranches, permissions: [...r.permissions] };
};
const kinds = (key: string) =>
  kindsFor(role(key))
    .map((k) => k.key)
    .sort();

describe("who gets which email", () => {
  it("the owner gets reports, refunds and money, but nothing about the backup or the system", () => {
    expect(kinds("owner")).toEqual(["login", "money_diff", "money_open", "monthly", "morning", "refund", "weekly"]);
  });
  it("the super admin gets only the system, new versions and the own login", () => {
    expect(kinds("super_admin")).toEqual(["login", "system", "version"]);
  });
  it("a branch manager gets the morning report and the money check", () => {
    expect(kinds("branch_manager")).toEqual(["money_diff", "money_open", "morning"]);
  });
  it("counter workers and drivers get nothing", () => {
    for (const r of READY_ROLES.map((x) => x.key))
      if (!["owner", "super_admin", "branch_manager"].includes(r)) expect(kinds(r), r).toEqual([]);
  });
  it("only safety emails are always on", () => {
    expect(EMAIL_KINDS.filter((k) => k.always).map((k) => k.key)).toEqual(["system", "login"]);
  });
});

describe("when a report is due", () => {
  const at = (iso: string, calendar: "gregorian" | "ethiopian" = "gregorian") =>
    dueReports(new Date(iso), "Africa/Addis_Ababa", calendar);
  const kindsAt = (iso: string) => at(iso).map((d) => d.kind);

  it("nothing before 7:00 in Ethiopia (04:00 UTC)", () => {
    expect(at("2027-02-01T03:59:00Z")).toEqual([]);
    expect(kindsAt("2027-02-01T04:00:00Z")).toEqual(["morning", "weekly", "monthly"]);
  });
  it("the morning report is about yesterday, the weekly one about Monday to Sunday, the monthly one about the whole month", () => {
    expect(at("2027-02-01T05:00:00Z")).toEqual([
      { kind: "morning", key: "morning:2027-02-01", from: "2027-01-31", to: "2027-01-31" },
      { kind: "weekly", key: "weekly:2027-02-01", from: "2027-01-25", to: "2027-01-31" },
      { kind: "monthly", key: "monthly:2027-02-01", from: "2027-01-01", to: "2027-01-31" },
    ]);
  });
  it("the computer was off: weekly until Wednesday, monthly until day 5, with the same key (so never two times)", () => {
    expect(kindsAt("2027-02-03T10:00:00Z")).toEqual(["morning", "weekly", "monthly"]);
    expect(at("2027-02-03T10:00:00Z")[1].key).toBe("weekly:2027-02-01");
    expect(at("2027-02-05T10:00:00Z").map((d) => d.key)).toEqual(["morning:2027-02-05", "monthly:2027-02-01"]);
    expect(kindsAt("2027-02-06T10:00:00Z")).toEqual(["morning"]);
  });
  it("Ethiopian calendar: the month is the Ethiopian month", () => {
    // 1 Yekatit 2019 = 8 February 2027. Tir is 9 January to 7 February.
    expect(at("2027-02-08T05:00:00Z", "ethiopian").find((d) => d.kind === "monthly")).toEqual({
      kind: "monthly",
      key: "monthly:2027-02-08",
      from: "2027-01-09",
      to: "2027-02-07",
    });
    expect(at("2027-02-01T05:00:00Z", "ethiopian").some((d) => d.kind === "monthly")).toBe(false);
  });
});

describe("the look of an email", () => {
  const page = (parts: Part[]) => ({ company: "C", color: "#2563eb", title: "T", parts, foot: "F" });
  it("what people type can not become a part of the page", () => {
    const x = "<img src=x onerror=1><b>";
    const parts: Part[] = [
      { kind: "text", text: x },
      { kind: "note", text: x, tone: "warn" },
      { kind: "hero", label: x, value: x, change: { tone: "bad", text: x }, more: [{ value: x }] },
      { kind: "stats", list: [{ label: x, value: x, change: { tone: "good", text: x } }] },
      { kind: "todo", title: x, list: [{ count: 1, label: x, sub: x }] },
      { kind: "bars", title: x, list: [{ label: x, value: 1, on: true }] },
      { kind: "lines", title: x, list: [{ name: x, sub: x, values: [x] }], total: [x], more: x },
      { kind: "facts", title: x, list: [[x, x]] },
      { kind: "list", title: x, list: [x] },
      { kind: "button", label: x, url: 'https://a.example/"><b>' },
    ];
    const e = makeEmail({ company: x, color: "red;}", title: x, over: x, preview: x, parts, foot: x });
    expect(e.html).not.toMatch(/<img|<b>|red;/);
    expect(e.html).not.toContain('example/"');
    expect(e.text).toContain(x); // plain text: shown as it is, never run
  });
  it("nothing is loaded from the internet: the logo travels inside the email", () => {
    const e = makeEmail({ ...page([]), logo: true });
    expect(e.html.match(/src="[^"]*"/g)).toEqual([`src="cid:${LOGO_ID}"`]);
    expect(e.html).not.toMatch(/https?:|url\(|<script|<link/);
  });
  it("days without money do not break the bars", () => {
    const list = ["Mon", "Tue"].map((label) => ({ label, value: 0, on: label === "Tue" }));
    expect(makeEmail(page([{ kind: "bars", title: "Money", list }])).html).not.toMatch(/NaN|Infinity/);
  });
  it("more or less than before is said in words too, not only with a color", () => {
    const c = (now: number, before: number, how: "count" | "percent") => changeText(now, before, "the day before", how);
    expect(c(110, 100, "percent")).toMatchObject({ tone: "good", text: expect.stringContaining("10% more") });
    expect(c(60, 100, "percent")).toMatchObject({ tone: "bad", text: expect.stringContaining("40% less") });
    expect(c(5, 0, "percent")!.text).not.toMatch(/Infinity|NaN|%/); // nothing before: no percent
    expect(c(7, 28, "count")).toMatchObject({ tone: "bad", text: expect.stringContaining("21 less") });
    expect(c(7, 7, "count")).toMatchObject({ tone: "same" });
  });
  it("no button when the system has no real web address", () => {
    for (const base of ["", "http://localhost:3000", "http://127.0.0.1"])
      expect(buttonTo("Open", "/x", base)).toEqual([]);
    expect(buttonTo("Open", "/x", "https://cargo.example/")).toEqual([
      { kind: "button", label: "Open", url: "https://cargo.example/x" },
    ]);
  });
  it("200 branches: the email shows 12, says how many more, keeps the total, and stays small", () => {
    const list = Array.from({ length: 200 }, (_, i) => ({ name: `Branch ${i}`, sub: "1 sent", values: ["1,000 ETB"] }));
    const part = linesPart("Branches", list, true, ["200,000 ETB"]) as Extract<Part, { kind: "lines" }>;
    expect(part.list).toHaveLength(12);
    expect(part.more).toContain("188 more");
    const { html } = makeEmail(page([part]));
    expect(html).toContain("200,000");
    expect(html.length).toBeLessThan(15_000); // Gmail cuts an email at 102 KB
  });
});

describe("errors of the email company in easy words", () => {
  it("knows what is wrong", () => {
    const p = (e: Parameters<typeof mailProblem>[0], gmail = false) => mailProblem(e, gmail);
    expect(
      p({ code: "EAUTH", responseCode: 535, response: "535 5.7.8 Username and Password not accepted" }, true),
    ).toEqual({
      what: "login",
      text: expect.stringContaining("App password"),
    });
    expect(p({ code: "EAUTH", responseCode: 535 }).text).toBe("The login or the password is wrong. Please check both.");
    expect(p({ code: "EDNS", message: "getaddrinfo ENOTFOUND x" }).what).toBe("later");
    expect(p({ code: "ETIMEDOUT", message: "Connection timeout" }).text).toContain("does not answer");
    expect(p({ responseCode: 550, response: "550 5.4.5 Daily user sending limit exceeded" }).what).toBe("later");
    expect(p({ code: "EENVELOPE", responseCode: 550, response: "550 5.1.1 No such user" }).what).toBe("address");
    expect(p({ responseCode: 421, response: "421 try later" }).what).toBe("later");
  });
  it("the quick choices", () => {
    expect(providerOf("gmail")).toMatchObject({ host: "smtp.gmail.com", port: 465 });
    expect(providerOf("brevo")).toMatchObject({ port: 587, login: "own" });
    expect(providerOf("nothing").key).toBe("other");
  });
});
