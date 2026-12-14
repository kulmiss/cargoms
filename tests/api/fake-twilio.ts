// A fake Twilio on port 4010. The test app sends WhatsApp/SMS here, never to the real Twilio.
// mode "ok" = sent, "fail" = Twilio says error, "badphone" = Twilio says wrong number, "down" = no internet (socket closed).
import http from "http";

export type Mode = "ok" | "fail" | "badphone" | "down";
export const fake = { mode: "ok" as Mode, calls: [] as { to: string; body: string }[] };
let server: http.Server | null = null;

export function startFakeTwilio(port = 4010) {
  return new Promise<void>((resolve) => {
    server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => {
        const p = new URLSearchParams(raw);
        fake.calls.push({ to: p.get("To") ?? "", body: p.get("Body") ?? "" });
        if (fake.mode === "down") return req.socket.destroy();
        res.setHeader("content-type", "application/json");
        if (fake.mode === "fail") return res.writeHead(500).end(JSON.stringify({ message: "Server error", code: 20500 }));
        if (fake.mode === "badphone") return res.writeHead(400).end(JSON.stringify({ message: "The 'To' number is not a valid phone number.", code: 21211 }));
        res.writeHead(201).end(JSON.stringify({ sid: "SM" + Math.random().toString(16).slice(2), status: "queued", price: null }));
      });
    });
    server.listen(port, "127.0.0.1", () => resolve());
  });
}

export function stopFakeTwilio() {
  return new Promise<void>((r) => (server ? server.close(() => r()) : r()));
}
