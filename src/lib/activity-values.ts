// The Activity Log saves what changed as data for the computer. Here it becomes a short list that people can read.
import { PERMISSION_GROUPS } from "./permissions";
import { BATCH_STATUS, SHIPMENT_STATUS } from "./status";
import { settingName } from "./activity-names";
import { DECORATIONS } from "./decorations";
import { PARTS, TEXTS, type PartKey, type TextKey } from "./website";

const NAMES: Record<string, string> = {
  a: "Answer",
  accentColor: "Accent color",
  active: "In use",
  airlineCost: "Airline cost",
  allBranches: "Sees all branches",
  authToken: "Auth Token",
  awbNumber: "Air waybill",
  boxNumber: "Box",
  boxNumbers: "Boxes",
  costCurrency: "Money type of the cost",
  currencies: "Money types",
  declaredValue: "Value",
  description: "Text",
  discount: "Discount",
  flightNumber: "Flight number",
  hidden: "Hidden parts",
  image: "Picture",
  inside: "What is inside",
  kind: "Type",
  lat: "Map place (latitude)",
  lng: "Map place (longitude)",
  lowAt: "Alert when under",
  loyaltyNo: "Shipment number of this customer",
  mainColor: "Main color",
  mode: "Price type",
  needsPhoto: "Needs a photo",
  new: "New price",
  offReason: "Why it is turned off",
  old: "Old price",
  on: "On",
  order: "Order of the parts",
  own: "Own parts",
  paid: "Paid",
  percent: "Percent",
  permissions: "May do",
  phoneCode: "Phone code",
  phoneLength: "Numbers in a phone",
  phoneLengthMax: "Numbers in a phone, at most",
  photoUrl: "Photo",
  photos: "Photos",
  pickedUpBy: "Picked up by",
  q: "Question",
  qty: "Number",
  returnOf: "Trip back of",
  event: "Event",
  until: "Last day",
  reviews: "What people say",
  subtotal: "Price before discount",
  timeZone: "Time zone",
  texts: "Texts",
  tin: "TIN number",
  topImage: "Big picture at the top",
  vat: "VAT",
  vatNo: "VAT number",
  vatOn: "VAT is on",
  vatPercent: "VAT percent",
  weightKg: "Weight (kg)",
};

const WORDS: Record<string, string> = {
  SHIPMENT: "Per shipment",
  HAND: "By hand",
  MANUAL: "By hand",
  ITEM: "Per box",
  KG: "Per kg",
  FIXED: "Fixed price",
  CASH: "Cash",
  MOBILE: "Mobile money",
  BANK: "Bank",
  COST: "Cost",
  REFUND: "Refund",
  RETURN: "Return",
  KEEP: "Keep it at the branch",
  YES: "Yes",
  NO: "No",
  PAY: "Pay money",
  FIX: "Repair",
  NOTHING: "Nothing",
  SENDER: "Sender",
  RECEIVER: "Receiver",
  receiver: "The receiver",
  gregorian: "Normal (Gregorian)",
  ethiopian: "Ethiopian",
  ...Object.fromEntries(DECORATIONS.map((d) => [d.key, d.name])),
};

const PERMISSIONS = new Map(PERMISSION_GROUPS.flatMap((g) => g.perms.map((p) => [p.key, p.label] as const)));

/** Only the computer needs these: long record numbers and save times. */
const HIDDEN = /^(id|key|formKey|stamp|createdAt|updatedAt|sentAt|by|entity)$|[a-z]Ids?$|(Hash|Key)$/;

/** "top.title" -> "Top of the page, Title". */
const websiteText = (key: TextKey) => `${PARTS[key.split(".")[0] as PartKey].name}, ${TEXTS[key].label}`;

/** "flightNumber" -> "Flight number". */
function nameOf(key: string): string {
  if (NAMES[key]) return NAMES[key];
  if (Object.hasOwn(TEXTS, key)) return websiteText(key as TextKey);
  if (settingName(key) !== key) return settingName(key);
  const t = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

type Day = (d: string) => string;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function valueOf(v: unknown, day: Day): string {
  if (v === null || v === undefined || v === "") return "Empty";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) {
    if (!v.length) return "None";
    if (v.some(isObject)) return v.map((x) => valueOf(x, day)).join("\n");
    return v.map((x) => valueOf(x, day)).join(", ");
  }
  if (isObject(v)) {
    const own = Object.entries(v).filter(([k, x]) => !HIDDEN.test(k) && x !== undefined);
    return own.map(([k, x]) => `${nameOf(k)}: ${valueOf(x, day)}`).join(", ") || "Empty";
  }
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(s)) return day(s);
  return PERMISSIONS.get(s) ?? SHIPMENT_STATUS[s]?.label ?? BATCH_STATUS[s]?.label ?? WORDS[s] ?? s;
}

export type ChangedLine = { name: string; before: string | null; after: string | null };

/** One line for each thing. null = that side was not saved. Things that stayed the same are left out. */
export function changedLines(before: unknown, after: unknown, day: Day = (d) => d): ChangedLine[] {
  const [b, a] = [before ?? null, after ?? null];
  if (b === null && a === null) return [];
  // A list, or one value alone (some settings): one line.
  if ((b !== null && !isObject(b)) || (a !== null && !isObject(a)))
    return [{ name: "Value", before: b === null ? null : valueOf(b, day), after: a === null ? null : valueOf(a, day) }];
  const [x, y] = [(b ?? {}) as Record<string, unknown>, (a ?? {}) as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])]
    .filter((k) => !HIDDEN.test(k))
    .filter((k) => b === null || a === null || (k in y && JSON.stringify(x[k]) !== JSON.stringify(y[k])))
    .map((k) => ({
      name: nameOf(k),
      before: b === null || !(k in x) ? null : valueOf(x[k], day),
      after: a === null || !(k in y) ? null : valueOf(y[k], day),
    }));
}
