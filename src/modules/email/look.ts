// How an email looks. Email programs are old: only simple tables and styles inside the tags work everywhere.
// Every email is made from the same parts, and the same parts also make the version without colors (plain text).
// Keep it small, so it opens fast on a phone: no pictures from the internet, short lists, and never close to 102 KB
// (Gmail cuts a longer email). Long tables belong in the Excel and PDF files.
import { contrast, textOn } from "@/lib/website";

/** What a change is good for. good = green, bad = orange, same = grey. The words say it too, not only the color. */
export type Change = { tone: "good" | "bad" | "same"; text: string };

export type Part =
  | { kind: "text"; text: string }
  | { kind: "note"; text: string; tone: "warn" | "danger" | "ok" }
  /** One big number, the most important of the email. more = the same in other currencies. */
  | { kind: "hero"; label: string; value: string; change?: Change; more?: { value: string; change?: Change }[] }
  /** Up to 3 numbers next to each other. */
  | { kind: "stats"; list: { label: string; value: string; change?: Change }[] }
  /** What waits for somebody. Red, and high up in the email. */
  | { kind: "todo"; title: string; list: { count: number; label: string; sub?: string }[] }
  /** One bar for each day. on = the day of this report. */
  | { kind: "bars"; title: string; list: { label: string; value: number; on: boolean }[] }
  /** One line for each branch, route... Name on the left, numbers on the right. */
  | {
      kind: "lines";
      title: string;
      list: { name: string; sub?: string; values: string[] }[];
      total?: string[];
      more?: string;
    }
  /** Small facts: what it is on the left, the answer on the right. */
  | { kind: "facts"; title?: string; list: [string, string][] }
  | { kind: "list"; title?: string; list: string[] }
  | { kind: "button"; label: string; url: string };

export type EmailPage = {
  company: string;
  color: string;
  title: string;
  /** Small words above the title, like "Morning report". */
  over?: string;
  /** What the list of emails on the phone shows after the subject. */
  preview?: string;
  /** Show the logo. The picture itself is put in the email by smtp.ts. */
  logo?: boolean;
  parts: Part[];
  foot: string;
};

/** The logo travels inside the email, so the phone does not have to load it from our system. */
export const LOGO_ID = "company-logo";

/** Names and notes come from people. Nothing they type may become a part of the page. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A button to a page of the system. Not when the system has no real web address: the link would not open on a phone. */
export function buttonTo(label: string, path: string, base = process.env.APP_URL ?? ""): Part[] {
  if (!/^https?:\/\//.test(base) || /\/\/(localhost|127\.)/.test(base)) return [];
  return [{ kind: "button", label, url: base.replace(/\/$/, "") + path }];
}

const INK = "#0f172a";
const GREY = "#64748b";
const LINE = "#e2e8f0";
const RED = "#b91c1c";
const TONE = {
  warn: "background:#fffbeb;color:#78350f;",
  danger: "background:#fef2f2;color:#7f1d1d;",
  ok: "background:#ecfdf5;color:#064e3b;",
};
const CHANGE = { good: "#047857", bad: "#b45309", same: GREY };

const TABLE = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"';
const small = (t: string, more = "") => `<div style="font-size:13px;line-height:18px;color:${GREY};${more}">${t}</div>`;
const heading = (t: string, color = INK) =>
  `<h2 style="margin:28px 0 4px;font-size:15px;line-height:22px;color:${color};">${esc(t)}</h2>`;
const change = (c?: Change) =>
  c
    ? `<div style="font-size:13px;line-height:18px;color:${CHANGE[c.tone]};${c.tone === "same" ? "" : "font-weight:600;"}">${esc(c.text)}</div>`
    : "";
/** "35,816 ETB": the number big, the currency small. */
const money = (v: string, size: number) => {
  const m = /^(-?[\d.,]+)[\s\u00a0]([A-Z]{3})$/.exec(v);
  return m ? `${m[1]}<span style="font-size:${size}px;color:${GREY};font-weight:600;">&nbsp;${m[2]}</span>` : esc(v);
};
/** 35816 -> "35.8k": short enough to stand on a bar. */
const short = (n: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n).toLowerCase();

const BAR_HEIGHT = 64;

function partHtml(p: Part, color: string): string {
  switch (p.kind) {
    case "text":
      return `<p style="margin:16px 0;font-size:15px;line-height:23px;">${esc(p.text)}</p>`;
    case "note":
      return `<div style="margin:16px 0;padding:12px 16px;border-radius:10px;font-size:14px;line-height:21px;${TONE[p.tone]}">${esc(p.text)}</div>`;
    case "button":
      return `<p style="margin:28px 0 4px;"><a href="${esc(p.url)}" style="display:inline-block;background:${color};color:${textOn(color)};text-decoration:none;font-weight:600;font-size:15px;padding:13px 24px;border-radius:10px;">${esc(p.label)}</a></p>`;
    case "hero":
      return `${small(esc(p.label), "margin-top:22px;")}<div style="font-size:38px;line-height:46px;font-weight:700;letter-spacing:-1px;">${money(p.value, 17)}</div>${change(p.change)}${(
        p.more ?? []
      )
        .map(
          (m) =>
            `<div style="margin-top:8px;font-size:17px;line-height:24px;font-weight:700;">${money(m.value, 12)}</div>${change(m.change)}`,
        )
        .join("")}`;
    case "stats":
      return `${TABLE} style="table-layout:fixed;margin:24px 0 0;border-top:1px solid ${LINE};border-bottom:1px solid ${LINE};"><tr>${p.list
        .map(
          (n) =>
            `<td valign="top" style="padding:14px 6px 14px 0;">${small(esc(n.label))}<div style="font-size:24px;line-height:32px;font-weight:700;">${money(n.value, 13)}</div>${change(n.change)}</td>`,
        )
        .join("")}</tr></table>`;
    case "todo":
      return `<div style="margin:24px 0 0;padding:14px 16px 6px;border-radius:12px;background:#fef2f2;"><h2 style="margin:0 0 4px;font-size:15px;line-height:22px;color:${RED};">${esc(p.title)}</h2>${TABLE}>${p.list
        .map(
          (t) =>
            `<tr><td width="52" valign="top" style="padding:8px 8px 8px 0;font-size:22px;line-height:24px;font-weight:700;color:${RED};">${t.count.toLocaleString("en-US")}</td><td style="padding:8px 0;font-size:15px;line-height:22px;font-weight:600;">${esc(t.label)}${t.sub ? small(esc(t.sub), "font-weight:400;color:#475569;") : ""}</td></tr>`,
        )
        .join("")}</table></div>`;
    case "bars": {
      const top = Math.max(...p.list.map((b) => b.value), 1);
      // On a color that is too light to see on white, the bar is dark.
      const strong = contrast(color, "#ffffff") >= 3 ? color : INK;
      const best = p.list.findIndex((b) => b.value === top);
      const cells = p.list.map((b, i) => {
        const h = Math.max(2, Math.round((Math.max(0, b.value) / top) * BAR_HEIGHT));
        const label = b.on || i === best ? short(b.value) : "&nbsp;";
        return `<td align="center" valign="bottom" style="font-size:11px;line-height:16px;color:${b.on ? INK : GREY};font-weight:${b.on ? 700 : 400};">${label}<div style="height:${h}px;max-width:26px;margin:2px auto 0;border-radius:4px 4px 0 0;background:${b.on ? strong : "#cbd5e1"};font-size:0;line-height:0;">&nbsp;</div></td>`;
      });
      const days = p.list.map(
        (b) =>
          `<td align="center" style="border-top:1px solid ${LINE};padding-top:5px;font-size:12px;line-height:16px;color:${b.on ? INK : GREY};font-weight:${b.on ? 700 : 400};">${esc(b.label)}</td>`,
      );
      return `${heading(p.title)}${TABLE} style="table-layout:fixed;margin-top:8px;"><tr>${cells.join("")}</tr><tr>${days.join("")}</tr></table>`;
    }
    case "lines": {
      const row = (name: string, sub: string | undefined, values: string[], last = false) =>
        `<tr><td style="padding:10px 8px 10px 0;border-top:1px solid ${LINE};font-size:15px;line-height:21px;font-weight:${last ? 700 : 600};">${esc(name)}${sub ? small(esc(sub), "font-weight:400;") : ""}</td><td align="right" valign="top" style="padding:10px 0;border-top:1px solid ${LINE};font-size:15px;line-height:21px;font-weight:${last ? 700 : 600};white-space:nowrap;">${values.map((v) => money(v, 12)).join("<br>")}</td></tr>`;
      if (!p.list.length) return `${heading(p.title)}${small("Nothing for these days.")}`;
      return `${heading(p.title)}${TABLE} style="margin-top:6px;">${p.list.map((l) => row(l.name, l.sub, l.values)).join("")}${p.total ? row("Total", undefined, p.total, true) : ""}</table>${p.more ? small(esc(p.more), "margin-top:4px;") : ""}`;
    }
    case "facts":
      return `${p.title ? heading(p.title) : ""}${TABLE} style="margin:${p.title ? 6 : 16}px 0 16px;">${p.list
        .map(
          ([k, v]) =>
            `<tr><td valign="top" style="padding:9px 12px 9px 0;border-top:1px solid ${LINE};font-size:14px;line-height:21px;color:${GREY};">${esc(k)}</td><td align="right" valign="top" style="padding:9px 0;border-top:1px solid ${LINE};font-size:15px;line-height:21px;font-weight:600;">${esc(v)}</td></tr>`,
        )
        .join("")}</table>`;
    case "list":
      return `${p.title ? heading(p.title) : ""}<ul style="margin:4px 0 16px;padding-left:20px;font-size:15px;line-height:24px;">${p.list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  }
}

const withChange = (v: string, c?: Change) => (c ? `${v} (${c.text})` : v);

function partText(p: Part): string {
  const title = (t: string | undefined, rows: string[]) => [...(t ? [t.toUpperCase()] : []), ...rows].join("\n");
  switch (p.kind) {
    case "text":
    case "note":
      return p.text;
    case "button":
      return `${p.label}: ${p.url}`;
    case "hero":
      return [
        `${p.label}: ${withChange(p.value, p.change)}`,
        ...(p.more ?? []).map((m) => withChange(m.value, m.change)),
      ].join("\n");
    case "stats":
      return p.list.map((n) => `${n.label}: ${withChange(n.value, n.change)}`).join("\n");
    case "todo":
      return title(
        p.title,
        p.list.map((t) => `- ${t.count} ${t.label}${t.sub ? ` (${t.sub})` : ""}`),
      );
    case "bars":
      return title(
        p.title,
        p.list.map((b) => `${b.label}: ${b.value.toLocaleString("en-US")}`),
      );
    case "lines":
      return title(p.title, [
        ...(p.list.length
          ? p.list.map((l) => `${l.name}: ${l.values.join(", ")}${l.sub ? ` (${l.sub})` : ""}`)
          : ["Nothing for these days."]),
        ...(p.total ? [`Total: ${p.total.join(", ")}`] : []),
        ...(p.more ? [p.more] : []),
      ]);
    case "facts":
      return title(
        p.title,
        p.list.map(([k, v]) => `${k}: ${v}`),
      );
    case "list":
      return title(
        p.title,
        p.list.map((x) => `- ${x}`),
      );
  }
}

// table-layout:fixed = nothing can make the email wider than the phone.
export function makeEmail(e: EmailPage): { html: string; text: string } {
  const color = /^#[0-9a-fA-F]{6}$/.test(e.color) ? e.color : "#2563eb";
  const logo = e.logo
    ? `<td width="46"><img src="cid:${LOGO_ID}" width="36" height="36" alt="" style="display:block;border-radius:8px;"></td>`
    : "";
  const preview = e.preview
    ? `<div style="display:none;max-height:0;overflow:hidden;">${esc(e.preview)}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>`
    : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(e.title)}</title></head><body style="margin:0;padding:0;background:#f1f5f9;">${preview}
${TABLE} bgcolor="#f1f5f9" style="table-layout:fixed;"><tr><td align="center" style="padding:20px 10px;">
${TABLE} bgcolor="#ffffff" style="table-layout:fixed;max-width:600px;text-align:left;border-radius:16px;border-top:4px solid ${color};color:${INK};font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<tr><td style="padding:20px 24px 0;">${TABLE}><tr>${logo}<td style="font-size:15px;line-height:20px;font-weight:700;">${esc(e.company)}</td></tr></table></td></tr>
<tr><td style="padding:22px 24px 26px;overflow-wrap:anywhere;">${e.over ? small(esc(e.over), "font-weight:600;") : ""}<h1 style="margin:0;font-size:23px;line-height:30px;letter-spacing:-0.3px;">${esc(e.title)}</h1>
${e.parts.map((p) => partHtml(p, color)).join("\n")}
</td></tr>
<tr><td style="padding:16px 24px 20px;border-top:1px solid ${LINE};">${small(esc(e.foot), "font-size:12px;")}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    e.company,
    e.over ? `${e.over}: ${e.title}` : e.title,
    ...e.parts.map((p) => partText(p)),
    "--",
    e.foot,
  ].join("\n\n");
  return { html, text };
}
