// A fake Twilio on port 4010. The test app sends WhatsApp/SMS here, never to the real Twilio.
// FAKE_TWILIO_HOST=0.0.0.0 lets the staging copy (in Docker) reach it too (scripts/staging/run.sh).
// mode "ok" = sent, "fail" = Twilio says error, "badphone" = Twilio says wrong number, "down" = no internet (socket closed).
import http from "http";

export type Mode = "ok" | "fail" | "badphone" | "down";
export const fake = {
  mode: "ok" as Mode,
  /** Twilio needs this long to answer (0 = at once). most = the most messages it got at the same moment. */
  waitMs: 0,
  now: 0,
  most: 0,
  calls: [] as {
    to: string;
    body: string;
    from?: string;
    account?: string;
    auth?: string;
    template?: string;
    vars?: string;
  }[],
  telegram: [] as { chat: string; text: string }[],
  /** Alerts sent to phones of drivers (the fake Google). The app is deleted from gonePhones: they have no app any more. */
  push: [] as { fid: string; title: string; body: string; pass: string; project: string }[],
  gonePhones: [] as string[],
  wrongKey: false,
  /** The answer to "who wrote to the bot?" (getUpdates), and the bot tokens this fake does not know. */
  updates: [] as object[],
  wrongTokens: [] as string[],
  /** Chats that Telegram cannot reach (the person blocked the bot). */
  wrongChats: [] as string[],
  /** Groups that got a new number: old number -> new number. */
  movedGroups: {} as Record<string, number>,
  /** The bot token of the last Telegram message. */
  lastBot: "",
  /** Files sent to the fake Telegram (the backup file). */
  files: [] as { chat: string; name: string; caption: string; body: string }[],
};
/** Like the real one: 100 at most, the oldest first. offset=-100 = the newest 100. */
const newest = (url: string) => {
  const offset = Number(new URL(url, "http://x").searchParams.get("offset"));
  return (offset < 0 ? fake.updates.slice(offset) : fake.updates).slice(0, 100);
};
let server: http.Server | null = null;

export function startFakeTwilio(port = 4010) {
  return new Promise<void>((resolve) => {
    server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", async () => {
        // The same fake also plays Google: a pass for our key, and alerts to phones.
        if (req.url === "/token") {
          if (fake.mode === "down") return req.socket.destroy();
          res.setHeader("content-type", "application/json");
          if (fake.wrongKey) return res.writeHead(400).end(JSON.stringify({ error: "invalid_grant" }));
          return res.writeHead(200).end(JSON.stringify({ access_token: "google-pass", expires_in: 3600 }));
        }
        const project = req.url?.match(/^\/v1\/projects\/([^/]+)\/messages:send$/)?.[1];
        if (project) {
          const m = JSON.parse(raw).message;
          if (fake.gonePhones.includes(m.fid)) return res.writeHead(404).end("{}");
          const pass = (req.headers.authorization ?? "").replace("Bearer ", "");
          fake.push.push({ fid: m.fid, ...m.notification, pass, project });
          return res.writeHead(200).end("{}");
        }
        // The same fake also plays Telegram (phone alerts for the owner).
        const [, bot, method] = req.url?.match(/^\/bot([^/]+)\/(\w+)(?:\?.*)?$/) ?? [];
        if (bot) fake.lastBot = bot;
        if (method === "getMe" || method === "getUpdates") {
          if (fake.mode === "down") return req.socket.destroy();
          res.setHeader("content-type", "application/json");
          if (fake.wrongTokens.includes(bot))
            return res.writeHead(401).end(JSON.stringify({ ok: false, error_code: 401, description: "Unauthorized" }));
          const result = method === "getMe" ? { id: 1, is_bot: true } : newest(req.url!);
          return res.writeHead(200).end(JSON.stringify({ ok: true, result }));
        }
        if (req.url?.endsWith("/sendMessage")) {
          if (fake.mode === "down") return req.socket.destroy();
          const j = JSON.parse(raw || "{}");
          if (fake.wrongChats.includes(String(j.chat_id)))
            return res.writeHead(403).end(JSON.stringify({ ok: false, error_code: 403, description: "Forbidden" }));
          const moved = fake.movedGroups[String(j.chat_id)];
          if (moved)
            return res.writeHead(400).end(
              JSON.stringify({
                ok: false,
                error_code: 400,
                description: "Bad Request: group chat was upgraded to a supergroup chat",
                parameters: { migrate_to_chat_id: moved },
              }),
            );
          fake.telegram.push({ chat: String(j.chat_id), text: String(j.text) });
          res.setHeader("content-type", "application/json");
          return res.writeHead(200).end(JSON.stringify({ ok: true, result: { message_id: fake.telegram.length } }));
        }
        if (req.url?.endsWith("/sendDocument")) {
          if (fake.mode === "down") return req.socket.destroy();
          const part = (n: string) => raw.match(new RegExp(`name="${n}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`))?.[1] ?? "";
          fake.files.push({
            chat: part("chat_id"),
            caption: part("caption"),
            name: raw.match(/filename="([^"]+)"/)?.[1] ?? "",
            body: raw.match(/filename="[^"]+"\r\n[^\r]*\r\n\r\n([\s\S]*?)\r\n--/)?.[1] ?? "",
          });
          res.setHeader("content-type", "application/json");
          return res.writeHead(200).end(JSON.stringify({ ok: true, result: { message_id: 1 } }));
        }
        const p = new URLSearchParams(raw);
        // account = the Account SID in the address; auth = "SID:token" the app used (to check Settings keys).
        const account = req.url?.match(/\/Accounts\/([^/]+)\//)?.[1];
        const auth = Buffer.from((req.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString();
        fake.calls.push({
          to: p.get("To") ?? "",
          body: p.get("Body") ?? "",
          from: p.get("From") ?? p.get("MessagingServiceSid") ?? "",
          account,
          auth,
          template: p.get("ContentSid") ?? undefined, // a WhatsApp template and the words for it
          vars: p.get("ContentVariables") ?? undefined,
        });
        if (fake.waitMs) {
          fake.most = Math.max(fake.most, ++fake.now);
          await new Promise((r) => setTimeout(r, fake.waitMs));
          fake.now--;
        }
        if (fake.mode === "down") return req.socket.destroy();
        res.setHeader("content-type", "application/json");
        if (fake.mode === "fail")
          return res.writeHead(500).end(JSON.stringify({ message: "Server error", code: 20500 }));
        if (fake.mode === "badphone")
          return res
            .writeHead(400)
            .end(JSON.stringify({ message: "The 'To' number is not a valid phone number.", code: 21211 }));
        res
          .writeHead(201)
          .end(JSON.stringify({ sid: "SM" + Math.random().toString(16).slice(2), status: "queued", price: null }));
      });
    });
    server.listen(port, process.env.FAKE_TWILIO_HOST ?? "127.0.0.1", () => resolve());
  });
}

export function stopFakeTwilio() {
  return new Promise<void>((r) => (server ? server.close(() => r()) : r()));
}
