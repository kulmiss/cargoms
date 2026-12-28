// How an email looks. Email programs are old: only simple tables and styles inside the tags work everywhere.
// Every email is made from the same parts, and the same parts also make the version without colors (plain text).
import type { Report, ReportColumn, ReportValue } from "@/modules/reports/service";
import { formatDayKey, type Calendar } from "@/lib/dates";

export type Part =
  | { kind: "text"; text: string }
  | { kind: "note"; text: string; tone: "warn" | "danger" | "ok" }
  | { kind: "numbers"; list: { label: string; value: string; sub?: string }[] }
  | { kind: "list"; title?: string; list: string[] }
  | { kind: "table"; title: string; note?: string; columns: ReportColumn[]; rows: Report["rows"]; more?: string }
  | { kind: "button"; label: string; url: string };

export type EmailPage = { company: string; color: string; title: string; parts: Part[]; foot: string };

const MAX_ROWS = 40;

/** Names and notes come from people. Nothing they type may become a part of the page. */
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A button to a page of the system. Not when the system has no real web address: the link would not open on a phone. */
export function buttonTo(label: string, path: string, base = process.env.APP_URL ?? ""): Part[] {
  if (!/^https?:\/\//.test(base) || /\/\/(localhost|127\.)/.test(base)) return [];
  return [{ kind: "button", label, url: base.replace(/\/$/, "") + path }];
}

/** A report as a table in the email. A long one is cut. */
export const reportTable = (r: Report, inFile: boolean): Part => {
  const totals = r.rows.filter((x) => x._total);
  const rows = r.rows.filter((x) => !x._total);
  const left = rows.length - MAX_ROWS;
  return {
    kind: "table",
    title: r.title,
    note: r.warning,
    columns: r.columns,
    rows: [...rows.slice(0, MAX_ROWS), ...totals],
    more: left > 0 ? `${left} more ${inFile ? "in the file" : "in the system, under Reports"}.` : undefined,
  };
};

function cell(v: ReportValue, c: ReportColumn, calendar: Calendar) {
  if (v == null || v === "") return "";
  if (c.type === "money")
    return (Number(v) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (c.type === "number") return (Number(v) || 0).toLocaleString("en-US");
  return formatDayKey(String(v), calendar);
}

const FONT = "font-family:Arial,Helvetica,sans-serif;";
const TONE = {
  warn: "background:#fffbeb;border:1px solid #fde68a;color:#78350f;",
  danger: "background:#fef2f2;border:1px solid #fecaca;color:#7f1d1d;",
  ok: "background:#ecfdf5;border:1px solid #a7f3d0;color:#064e3b;",
};

function partHtml(p: Part, color: string, calendar: Calendar): string {
  if (p.kind === "text") return `<p style="margin:0 0 16px;font-size:15px;line-height:22px;">${esc(p.text)}</p>`;
  if (p.kind === "note")
    return `<div style="margin:0 0 16px;padding:12px 14px;border-radius:8px;font-size:14px;line-height:20px;${TONE[p.tone]}">${esc(p.text)}</div>`;
  if (p.kind === "button")
    return `<p style="margin:8px 0 20px;"><a href="${esc(p.url)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 20px;border-radius:8px;">${esc(p.label)}</a></p>`;
  if (p.kind === "list")
    return `${p.title ? heading(p.title) : ""}<ul style="margin:0 0 16px;padding-left:20px;font-size:14px;line-height:22px;">${p.list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  if (p.kind === "numbers") {
    // Two next to each other. That fits on every phone.
    const box = (n?: (typeof p.list)[number]) =>
      n
        ? `<td width="50%" valign="top" style="padding:4px;"><div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;"><div style="font-size:12px;color:#64748b;">${esc(n.label)}</div><div style="font-size:20px;line-height:28px;font-weight:bold;">${esc(n.value)}</div>${n.sub ? `<div style="font-size:12px;color:#64748b;">${esc(n.sub)}</div>` : ""}</div></td>`
        : `<td width="50%"></td>`;
    const rows: string[] = [];
    for (let i = 0; i < p.list.length; i += 2) rows.push(`<tr>${box(p.list[i])}${box(p.list[i + 1])}</tr>`);
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">${rows.join("")}</table>`;
  }
  const side = (c: ReportColumn) => (c.type ? "right" : "left");
  const head = p.columns
    .map(
      (c) =>
        `<th align="${side(c)}" style="padding:8px;border-bottom:2px solid #cbd5e1;white-space:nowrap;">${esc(c.label)}</th>`,
    )
    .join("");
  const rows = p.rows.map((r) => {
    const style = r._total ? "font-weight:bold;background:#f1f5f9;" : "";
    const cells = p.columns.map((c, i) => {
      const v = r._total && i === 0 ? "Total" : cell(r[c.key], c, calendar);
      return `<td align="${side(c)}" style="padding:8px;border-bottom:1px solid #e2e8f0;${c.type ? "white-space:nowrap;" : ""}${style}">${esc(v)}</td>`;
    });
    return `<tr>${cells.join("")}</tr>`;
  });
  const note = p.note ? partHtml({ kind: "note", tone: "warn", text: p.note }, color, calendar) : "";
  const body = p.rows.length
    ? `<div style="overflow-x:auto;margin:0 0 16px;"><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;"><tr>${head}</tr>${rows.join("")}</table></div>`
    : `<p style="margin:0 0 16px;font-size:14px;color:#64748b;">Nothing for these days.</p>`;
  const more = p.more ? `<p style="margin:-8px 0 16px;font-size:13px;color:#64748b;">${esc(p.more)}</p>` : "";
  return heading(p.title) + note + body + more;
}

const heading = (t: string) => `<h2 style="margin:20px 0 8px;font-size:16px;line-height:22px;">${esc(t)}</h2>`;

function partText(p: Part, calendar: Calendar): string {
  if (p.kind === "text" || p.kind === "note") return p.text;
  if (p.kind === "button") return `${p.label}: ${p.url}`;
  if (p.kind === "list") return [...(p.title ? [p.title] : []), ...p.list.map((x) => `- ${x}`)].join("\n");
  if (p.kind === "numbers") return p.list.map((n) => `${n.label}: ${n.value}${n.sub ? ` (${n.sub})` : ""}`).join("\n");
  const rows = p.rows.map((r) =>
    p.columns.map((c, i) => (r._total && i === 0 ? "Total" : `${c.label}: ${cell(r[c.key], c, calendar)}`)).join(", "),
  );
  return [
    p.title.toUpperCase(),
    ...(p.note ? [p.note] : []),
    ...(rows.length ? rows : ["Nothing for these days."]),
    ...(p.more ? [p.more] : []),
  ].join("\n");
}

// table-layout:fixed = on a phone only a wide table moves sideways, not the whole email.
export function makeEmail(e: EmailPage, calendar: Calendar = "gregorian"): { html: string; text: string } {
  const color = /^#[0-9a-fA-F]{6}$/.test(e.color) ? e.color : "#2563eb";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(e.title)}</title></head><body style="margin:0;padding:0;background:#f1f5f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;background:#f1f5f9;"><tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;max-width:680px;background:#ffffff;border-radius:12px;color:#0f172a;${FONT}">
<tr><td style="background:${color};color:#ffffff;padding:14px 20px;border-radius:12px 12px 0 0;font-size:15px;font-weight:bold;">${esc(e.company)}</td></tr>
<tr><td style="padding:20px;"><h1 style="margin:0 0 12px;font-size:20px;line-height:26px;">${esc(e.title)}</h1>
${e.parts.map((p) => partHtml(p, color, calendar)).join("\n")}
</td></tr>
<tr><td style="padding:14px 20px;border-top:1px solid #e2e8f0;font-size:12px;line-height:18px;color:#64748b;">${esc(e.foot)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [e.company, e.title, ...e.parts.map((p) => partText(p, calendar)), "--", e.foot].join("\n\n");
  return { html, text };
}
