// The note of a message that was not sent. Twilio and the server give hard words, like "WHATSAPP: fetch failed".
// Here they become easy words. A note we do not know is shown as it is, so nothing is hidden.

const EASY: [RegExp, string][] = [
  [/fetch failed|network error|ECONN|ENOTFOUND|socket|terminated/i, "no connection to Twilio"],
  [/timeout|aborted/i, "Twilio did not answer in time"],
  [/not on whatsapp|not a valid whatsapp|63003|63024/i, "this phone has no WhatsApp"],
  [/authenticate|authentication|Twilio error 401/i, "the Twilio keys are wrong"],
  [/not a valid phone number|invalid 'to'|is not a mobile number|21211|21614/i, "the phone number is wrong"],
  [/unsubscribed|blacklist|21610/i, "this person stopped our messages"],
  [/insufficient (funds|balance)|suspended/i, "the Twilio account has no money or is closed"],
  [/^not delivered$|undelivered/i, "it did not arrive"],
];

/** "WHATSAPP: fetch failed | SMS: fetch failed" -> "WhatsApp and SMS: no connection to Twilio." */
export function messageNote(note: string | null | undefined): string {
  if (!note) return "";
  const parts = note.split(" | ").map((p) => {
    const m = /^(WHATSAPP|SMS): ([\s\S]*)$/.exec(p);
    const text = m ? m[2] : p;
    const easy = EASY.find(([re]) => re.test(text))?.[1];
    return { via: m ? (m[1] === "SMS" ? "SMS" : "WhatsApp") : "", text: easy ?? text.replace(/\.$/, "") };
  });
  const [a, b] = parts;
  const same = parts.length === 2 && a.via && b.via && a.text === b.text;
  const lines = same ? [`${a.via} and ${b.via}: ${a.text}`] : parts.map((p) => (p.via ? `${p.via}: ` : "") + p.text);
  return lines.map((l) => `${l.charAt(0).toUpperCase()}${l.slice(1)}.`).join(" ");
}
