// A fake email server on port 4011. The test app sends its emails here, never to a real person.
// FAKE_TWILIO_HOST=0.0.0.0 lets the staging copy (in Docker) reach it too, the same as the fake Twilio.
// mode "ok" = taken, "login" = wrong password, "limit" = too many today, "address" = this receiver does not exist,
// "down" = no internet (line closed).
import net from "net";

export type FakeMail = { to: string; from: string; login: string; raw: string; subject: string; text: string };
export const inbox = { mode: "ok" as "ok" | "login" | "limit" | "address" | "down", mails: [] as FakeMail[] };
let server: net.Server | null = null;

/** Opens the packed text of an email (quoted-printable or base64). */
function unpack(part: string) {
  const [head, ...rest] = part.split("\r\n\r\n");
  const body = rest.join("\r\n\r\n");
  if (/transfer-encoding: base64/i.test(head)) return Buffer.from(body, "base64").toString("utf8");
  if (!/quoted-printable/i.test(head)) return body;
  const bytes = body
    .replace(/=\r\n/g, "")
    .replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
  return Buffer.from(bytes, "latin1").toString("utf8");
}

export function readMail(raw: string) {
  const subject = (raw.match(/^Subject: (.*(?:\r\n[ \t].*)*)/m)?.[1] ?? "")
    .replace(/\?=\s+=\?/g, "?==?")
    .replace(/\r\n[ \t]/g, " ")
    .replace(/=\?UTF-8\?([QB])\?(.*?)\?=/gi, (_, how: string, t: string) =>
      how.toUpperCase() === "B"
        ? Buffer.from(t, "base64").toString("utf8")
        : Buffer.from(
            t.replace(/_/g, " ").replace(/=([0-9A-F]{2})/g, (__, h: string) => String.fromCharCode(parseInt(h, 16))),
            "latin1",
          ).toString("utf8"),
    );
  const plain = raw
    .split(/\r\n--[^\r\n]+\r\n/)
    .find((p) => /^Content-Type: text\/plain/im.test(p.split("\r\n\r\n")[0]));
  return { subject, text: plain ? unpack(plain) : "" };
}

export function startFakeEmail(port = 4011) {
  return new Promise<void>((resolve) => {
    server = net.createServer((s) => {
      if (inbox.mode === "down") return s.destroy();
      let data = "";
      let inBody = false;
      let mail = { to: "", from: "", login: "" };
      let login = "";
      const say = (t: string) => s.write(`${t}\r\n`);
      s.on("error", () => {});
      say("220 fake");
      s.on("data", (c) => {
        data += c.toString("latin1");
        for (;;) {
          if (inBody) {
            const end = data.indexOf("\r\n.\r\n");
            if (end < 0) return;
            const raw = data.slice(0, end).replace(/\r\n\.\./g, "\r\n.");
            data = data.slice(end + 5);
            inBody = false;
            if (inbox.mode === "limit") say("550 5.4.5 Daily user sending limit exceeded");
            else {
              inbox.mails.push({ ...mail, raw, ...readMail(raw) });
              say("250 OK");
            }
            continue;
          }
          const i = data.indexOf("\r\n");
          if (i < 0) return;
          const line = data.slice(0, i);
          data = data.slice(i + 2);
          if (/^EHLO/i.test(line)) s.write("250-fake\r\n250-AUTH PLAIN\r\n250 8BITMIME\r\n");
          else if (/^AUTH PLAIN /i.test(line)) {
            login = Buffer.from(line.slice(11), "base64").toString().split("\0").slice(1).join(":");
            say(inbox.mode === "login" ? "535 5.7.8 Username and Password not accepted" : "235 OK");
          } else if (/^MAIL FROM:/i.test(line)) {
            mail = { to: "", from: line.match(/<(.*?)>/)?.[1] ?? "", login };
            say("250 OK");
          } else if (/^RCPT TO:/i.test(line)) {
            mail.to = line.match(/<(.*?)>/)?.[1] ?? "";
            say(inbox.mode === "address" ? "550 5.1.1 No such user here" : "250 OK");
          } else if (/^DATA/i.test(line)) {
            inBody = true;
            say("354 go");
          } else if (/^QUIT/i.test(line)) {
            say("221 bye");
            s.end();
          } else say("250 OK");
        }
      });
    });
    server.listen(port, process.env.FAKE_TWILIO_HOST ?? "127.0.0.1", () => resolve());
  });
}

export function stopFakeEmail() {
  return new Promise<void>((r) => {
    if (!server) return r();
    server.close(() => r());
  });
}
