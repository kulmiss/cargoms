// Phone numbers. We keep every phone in full form, like +251911223344.

/** phoneLengthMax is only there when the length changes in a country (Germany: 10 to 11). */
export type PhoneRule = { phoneCode: string; phoneLength: number; phoneLengthMax?: number | null };

export function cleanPhone(input: string) {
  return input.replace(/[^\d+]/g, "");
}

/** The numbers to look for when someone searches a phone. Phones are saved as +251912..., but workers
 *  type 0912... or 00251912..., so the "+", "00" and the first "0" are taken away.
 *  Gives "" when the text is a name or an item code with some numbers in it (ADD-66929): these numbers are not a
 *  phone, and the search showed other people whose phone has the same numbers. A name with a full phone still works. */
export function searchDigits(input: string) {
  const digits = cleanPhone(input).replace(/\D/g, "").replace(/^0+/, "");
  return /\p{L}/u.test(input) && digits.length < 7 ? "" : digits;
}

/** How many numbers come after the phone code, in words: "9" or "10 to 11". */
export function phoneSize(rule: PhoneRule) {
  const max = rule.phoneLengthMax ?? 0;
  return max > rule.phoneLength ? `${rule.phoneLength} to ${max}` : String(rule.phoneLength);
}

/** In these countries the first 0 is a real part of the number (Ivory Coast: 07 12 34 56 78 is +225 07 12 34 56 78). */
const KEEPS_ZERO = new Set(["39", "225", "226", "229", "242", "378"]);

/** Turn what a worker typed into a full phone number for that country. Returns null if wrong. */
export function normalizePhone(input: string, rule: PhoneRule): string | null {
  const p = cleanPhone(input);
  const code = rule.phoneCode.replace("+", "");
  // The part after the phone code, or null when it is too short or too long.
  const local = (n: string) => {
    // People often type the 0 after the country code too: +251 0911 223 344. Take that 0 away.
    const part = KEEPS_ZERO.has(code) ? n : n.replace(/^0/, "");
    const max = rule.phoneLengthMax ?? rule.phoneLength;
    return /^\d+$/.test(part) && part.length >= rule.phoneLength && part.length <= max ? "+" + code + part : null;
  };
  if (p.startsWith("+") || p.startsWith("00")) {
    const full = p.replace(/^(\+|00)/, "");
    return full.startsWith(code) ? local(full.slice(code.length)) : null;
  }
  // "251911..." is a full number without the +. If that does not fit, it is a number inside the country.
  return (p.startsWith(code) ? local(p.slice(code.length)) : null) ?? local(p);
}

/** Check a full phone against a list of country rules. */
export function matchPhone(input: string, rules: PhoneRule[]): string | null {
  const p = cleanPhone(input);
  if (p.startsWith("+") || p.startsWith("00")) {
    for (const r of rules) {
      const n = normalizePhone(p, r);
      if (n) return n;
    }
    return null;
  }
  return null;
}

export function maskPhone(p: string) {
  return p.length > 6 ? p.slice(0, p.length - 6) + "***" + p.slice(-3) : "***";
}
