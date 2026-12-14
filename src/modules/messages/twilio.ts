import { createHmac, timingSafeEqual } from "crypto";

// Talks to Twilio (the service that sends WhatsApp and SMS).
// We use Twilio's web API directly, so no extra package is needed.
// TWILIO_API_URL is only for tests (a fake Twilio). Leave it empty in real use.

export type SendResult = { ok: true; sid: string; price: number | null; priceUnit: string | null } | { ok: false; error: string; code?: number };

export function twilioReady() {
  return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_WHATSAPP_FROM || process.env.TWILIO_SMS_FROM));
}

export function channelsReady() {
  return { WHATSAPP: !!(twilioReady() && process.env.TWILIO_WHATSAPP_FROM), SMS: !!(twilioReady() && process.env.TWILIO_SMS_FROM) };
}

/**
 * WhatsApp rule: messages that start a conversation must use a template approved by WhatsApp.
 * Make the templates in Twilio (Content Template Builder), then put their IDs in .env:
 *   TWILIO_CONTENT_SAVED_SENDER, TWILIO_CONTENT_SAVED_RECEIVER, TWILIO_CONTENT_READY, TWILIO_CONTENT_PICKED_UP
 * Template words: {{1}} = code, {{2}} = branch, {{3}} = tracking link, {{4}} = company name.
 * If no template is set, we send plain text (works in the Twilio sandbox and inside a 24-hour chat).
 */
export type Template = { kind: string; vars: Record<string, string> };

export async function twilioSend(channel: "WHATSAPP" | "SMS", to: string, body: string, statusCallback?: string, template?: Template): Promise<SendResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const token = process.env.TWILIO_AUTH_TOKEN!;
  const from = channel === "WHATSAPP" ? process.env.TWILIO_WHATSAPP_FROM : process.env.TWILIO_SMS_FROM;
  if (!sid || !token || !from) return { ok: false, error: `${channel === "WHATSAPP" ? "WhatsApp" : "SMS"} is not set up.` };
  const form = new URLSearchParams();
  form.set("To", channel === "WHATSAPP" ? `whatsapp:${to}` : to);
  if (from.startsWith("MG")) form.set("MessagingServiceSid", from);
  else form.set("From", channel === "WHATSAPP" && !from.startsWith("whatsapp:") ? `whatsapp:${from}` : from);
  const contentSid = channel === "WHATSAPP" && template ? process.env[`TWILIO_CONTENT_${template.kind}`] : undefined;
  if (contentSid) {
    form.set("ContentSid", contentSid);
    form.set("ContentVariables", JSON.stringify({ 1: template!.vars.code ?? "", 2: template!.vars.branch ?? "", 3: template!.vars.link ?? "", 4: template!.vars.company ?? "" }));
  } else form.set("Body", body);
  if (statusCallback) form.set("StatusCallback", statusCallback);
  try {
    const res = await fetch(`${(process.env.TWILIO_API_URL || "https://api.twilio.com").replace(/\/$/, "")}/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return { ok: false, error: String(data.message ?? `Twilio error ${res.status}`), code: Number(data.code) || undefined };
    if (data.status === "failed" || data.status === "undelivered") return { ok: false, error: String(data.error_message ?? "Not delivered") };
    return { ok: true, sid: String(data.sid), price: data.price ? Math.abs(Number(data.price)) : null, priceUnit: (data.price_unit as string) ?? null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }
}

/** Check that a call really comes from Twilio (X-Twilio-Signature). */
export function validTwilioSignature(url: string, params: Record<string, string>, signature: string | null) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
