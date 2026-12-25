import { route, readLimited } from "@/lib/api";
import { validTwilioSignature } from "@/modules/messages/twilio";
import { onStatus } from "@/modules/messages/service";

/** What Twilio sends here is about 1 KB. */
const MAX_BYTES = 64 * 1024;

// Twilio calls this to tell us if a message was delivered or failed.
// Anyone can call this address, so not more than 64 KB is read before the signature is checked.
export const POST = route({ public: true }, async ({ req }) => {
  const form = new URLSearchParams((await readLimited(req, MAX_BYTES)).toString("utf8"));
  const params: Record<string, string> = Object.fromEntries(form);
  const url = `${(process.env.APP_URL || "").replace(/\/$/, "")}/api/v1/messages/status`;
  if (!(await validTwilioSignature(url, params, req.headers.get("x-twilio-signature"))))
    return new Response("Bad signature", { status: 403 });
  if (params.MessageSid && params.MessageStatus)
    await onStatus(params.MessageSid, params.MessageStatus, params.ErrorCode);
  return new Response("<Response/>", { headers: { "Content-Type": "text/xml" } });
});
