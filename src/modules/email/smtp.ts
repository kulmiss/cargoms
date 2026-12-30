// Talks to the email company (SMTP, the normal way to send emails) and turns its errors into easy words.
import nodemailer, { type NodemailerError } from "nodemailer";
import { getSettings } from "@/lib/settings";
import { companyName } from "@/lib/company";
import { makeIcon } from "@/lib/phone-app";
import type { EmailConfig } from "./config";
import { LOGO_ID } from "./look";

export type Mail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  files?: { name: string; type: string; data: Uint8Array }[];
};

/**
 * What went wrong.
 * login = the account does not work, so no other email will go out now. address = only this receiver is wrong.
 * later = try again (no internet, server busy, too many emails today).
 */
export type MailProblem = { what: "login" | "address" | "later"; text: string };

/** SMTP_TEST_ADDRESS is only for tests (a fake email server, like 127.0.0.1:4011). Leave it empty in real use. */
function server(c: EmailConfig) {
  const test = process.env.SMTP_TEST_ADDRESS;
  if (test) return { host: test.split(":")[0], port: Number(test.split(":")[1]), secure: false, ignoreTLS: true };
  // Port 465 is locked from the start. On any other port the lock is a must before the password goes out.
  return { host: c.host, port: c.port, secure: c.port === 465, requireTLS: c.port !== 465 };
}

/** The logo of the company, small (some KB). It is shown at 36 points, and is sharp on a good phone. */
const logoPicture = () =>
  getSettings()
    .then((s) => makeIcon(108, s.branding))
    .catch(() => null);

/** Opens a line to the email company. Close it when all emails are sent. */
export function openMailer(c: EmailConfig) {
  const line = nodemailer.createTransport({
    ...server(c),
    pool: true,
    maxConnections: 2,
    auth: { user: c.user, pass: c.password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 60_000,
    // An email is only text and files that we made. It never opens a file or a web address by itself.
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return {
    async send(m: Mail): Promise<MailProblem | null> {
      const name =
        c.fromName ||
        (await getSettings()
          .then((s) => s.branding.name)
          .catch(() => companyName()));
      const logo = m.html.includes(`cid:${LOGO_ID}`) ? await logoPicture() : null;
      try {
        await line.sendMail({
          from: { name, address: c.from },
          to: m.to,
          replyTo: c.replyTo || undefined,
          subject: m.subject,
          text: m.text,
          // No picture (the database does not answer): the email goes without it.
          html: logo ? m.html : m.html.replace(/<img src="cid:[^>]*>/g, ""),
          attachments: [
            ...(logo
              ? [
                  {
                    filename: "logo.png",
                    contentType: "image/png",
                    content: logo,
                    cid: LOGO_ID,
                    contentDisposition: "inline" as const,
                  },
                ]
              : []),
            ...(m.files ?? []).map((f) => ({
              filename: f.name,
              contentType: f.type,
              content: Buffer.from(f.data),
            })),
          ],
          headers: { "Auto-Submitted": "auto-generated" }, // so "I am on holiday" programs do not answer
        });
        return null;
      } catch (e) {
        const p = mailProblem(e as NodemailerError, c.provider === "gmail");
        console.error("Email failed:", p.text);
        return p;
      }
    },
    close: () => line.close(),
  };
}

type ErrorParts = { code?: string; responseCode?: number; response?: string; message?: string };

/** The error of the email company in easy words. No database here, so it is easy to test. */
export function mailProblem(e: ErrorParts, gmail = false): MailProblem {
  const said = (e.response ?? e.message ?? "").replace(/\s+/g, " ").slice(0, 200);
  const n = e.responseCode ?? 0;
  // These two are about one person or one email. Before, the words "quota" and "limit" in them were read as
  // "too many emails for now", so the super admin was told the wrong thing, and it was tried 5 more times.
  const what = n >= 500 ? "address" : "later";
  if (/\b[45]\.2\.2\b|out of storage|(mailbox|inbox|account)[^.]* (is )?(full|over quota)/i.test(said))
    return {
      what,
      text: "The mailbox of this person is full. Ask the person to delete old emails, or use another address.",
    };
  if (/\b5\.3\.4\b|size limit|message (is )?too (big|large)|maximum (message )?size/i.test(said))
    return { what, text: "This email is too big for the email company." };
  if (/5\.4\.5|limit|quota|too many/i.test(said))
    return { what: "later", text: "The email company says: too many emails for now. We try again later." };
  if (e.code === "EAUTH" || e.code === "ENOAUTH" || n === 535 || n === 534)
    return {
      what: "login",
      text: gmail
        ? "Gmail does not accept this login. Use an App password (16 letters), not your normal Gmail password."
        : "The login or the password is wrong. Please check both.",
    };
  if (e.code === "EDNS" || /ENOTFOUND|EAI_AGAIN/.test(said))
    return { what: "later", text: "The email server was not found. Check the server name and the internet." };
  if (e.code === "ETLS" || /certificate|ssl|tls/i.test(said))
    return { what: "login", text: "No safe connection to the email server. Check the server name and the port." };
  if (e.code === "ETIMEDOUT" || e.code === "ECONNECTION" || e.code === "ESOCKET")
    return {
      what: "later",
      text: "The email server does not answer. Check the server name, the port and the internet. Some internet companies block emails.",
    };
  if (n >= 500 && /sender|from address|not verified|not authorized|not owned/i.test(said))
    return {
      what: "login",
      text: `The email company does not accept the address the emails come from. It says: ${said}`,
    };
  if (n >= 500 || e.code === "EENVELOPE")
    return { what: "address", text: `The email company did not take this email. It says: ${said}` };
  return { what: "later", text: `The email was not sent. The email company says: ${said || "nothing"}` };
}
