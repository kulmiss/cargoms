// Phone numbers. We keep every phone in full form, like +251911223344.

export type PhoneRule = { phoneCode: string; phoneLength: number };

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

/** Turn what a worker typed into a full phone number for that country. Returns null if wrong. */
export function normalizePhone(input: string, rule: PhoneRule): string | null {
  let p = cleanPhone(input);
  const code = rule.phoneCode.replace("+", "");
  if (p.startsWith("+")) p = p.slice(1);
  else if (p.startsWith("00")) p = p.slice(2);
  else if (p.startsWith("0")) p = code + p.slice(1);
  else if (!p.startsWith(code) || p.length === rule.phoneLength) p = code + p;
  if (!p.startsWith(code)) return null;
  let national = p.slice(code.length);
  // People often type the 0 after the country code too: +251 0911 223 344. Take that 0 away.
  if (national.length === rule.phoneLength + 1 && national.startsWith("0")) national = national.slice(1);
  p = code + national;
  if (national.length !== rule.phoneLength || !/^\d+$/.test(national)) return null;
  return "+" + p;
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

// Countries we know. The super admin picks from this list when adding a country.
export const KNOWN_COUNTRIES = [
  {
    code: "ET",
    name: "Ethiopia",
    phoneCode: "+251",
    phoneLength: 9,
    currencies: ["ETB"],
    timeZone: "Africa/Addis_Ababa",
  },
  {
    code: "SO",
    name: "Somalia",
    phoneCode: "+252",
    phoneLength: 9,
    currencies: ["USD", "SOS"],
    timeZone: "Africa/Mogadishu",
  },
  {
    code: "DJ",
    name: "Djibouti",
    phoneCode: "+253",
    phoneLength: 8,
    currencies: ["DJF", "USD"],
    timeZone: "Africa/Djibouti",
  },
  { code: "KE", name: "Kenya", phoneCode: "+254", phoneLength: 9, currencies: ["KES"], timeZone: "Africa/Nairobi" },
  {
    code: "SD",
    name: "Sudan",
    phoneCode: "+249",
    phoneLength: 9,
    currencies: ["SDG", "USD"],
    timeZone: "Africa/Khartoum",
  },
  {
    code: "SS",
    name: "South Sudan",
    phoneCode: "+211",
    phoneLength: 9,
    currencies: ["SSP", "USD"],
    timeZone: "Africa/Juba",
  },
  { code: "ER", name: "Eritrea", phoneCode: "+291", phoneLength: 7, currencies: ["ERN"], timeZone: "Africa/Asmara" },
  { code: "UG", name: "Uganda", phoneCode: "+256", phoneLength: 9, currencies: ["UGX"], timeZone: "Africa/Kampala" },
  {
    code: "TZ",
    name: "Tanzania",
    phoneCode: "+255",
    phoneLength: 9,
    currencies: ["TZS"],
    timeZone: "Africa/Dar_es_Salaam",
  },
  { code: "RW", name: "Rwanda", phoneCode: "+250", phoneLength: 9, currencies: ["RWF"], timeZone: "Africa/Kigali" },
  { code: "YE", name: "Yemen", phoneCode: "+967", phoneLength: 9, currencies: ["YER", "USD"], timeZone: "Asia/Aden" },
  {
    code: "AE",
    name: "United Arab Emirates",
    phoneCode: "+971",
    phoneLength: 9,
    currencies: ["AED"],
    timeZone: "Asia/Dubai",
  },
  { code: "SA", name: "Saudi Arabia", phoneCode: "+966", phoneLength: 9, currencies: ["SAR"], timeZone: "Asia/Riyadh" },
];
