import { validTwilioSignature } from "@/modules/messages/twilio";
import { onStatus } from "@/modules/messages/service";

// Twilio calls this to tell us if a message was delivered or failed.
export async function POST(req: Request) {
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));
  const url = `${(process.env.APP_URL || "").replace(/\/$/, "")}/api/v1/messages/status`;
  if (!(await validTwilioSignature(url, params, req.headers.get("x-twilio-signature"))))
    return new Response("Bad signature", { status: 403 });
  if (params.MessageSid && params.MessageStatus)
    await onStatus(params.MessageSid, params.MessageStatus, params.ErrorCode);
  return new Response("<Response/>", { headers: { "Content-Type": "text/xml" } });
}
