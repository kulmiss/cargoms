// Talks to Twilio (the service that sends WhatsApp and SMS).
// We use Twilio's web API directly, so no extra package is needed.

export type SendResult = { ok: true; sid: string; price: number | null; priceUnit: string | null } | { ok: false; error: string; code?: number };

export function twilioReady() {
  return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_WHATSAPP_FROM || process.env.TWILIO_SMS_FROM));
}

export function channelsReady() {
  return { WHATSAPP: !!(twilioReady() && process.env.TWILIO_WHATSAPP_FROM), SMS: !!(twilioReady() && process.env.TWILIO_SMS_FROM) };
}

export async function twilioSend(channel: "WHATSAPP" | "SMS", to: string, body: string, statusCallback?: string): Promise<SendResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const token = process.env.TWILIO_AUTH_TOKEN!;
  const from = channel === "WHATSAPP" ? process.env.TWILIO_WHATSAPP_FROM : process.env.TWILIO_SMS_FROM;
  if (!sid || !token || !from) return { ok: false, error: `${channel === "WHATSAPP" ? "WhatsApp" : "SMS"} is not set up.` };
  const form = new URLSearchParams();
  form.set("To", channel === "WHATSAPP" ? `whatsapp:${to}` : to);
  if (from.startsWith("MG")) form.set("MessagingServiceSid", from);
  else form.set("From", channel === "WHATSAPP" && !from.startsWith("whatsapp:") ? `whatsapp:${from}` : from);
  form.set("Body", body);
  if (statusCallback) form.set("StatusCallback", statusCallback);
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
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
