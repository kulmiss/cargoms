// Money. Each country's money is shown on its own. We never mix money types.

export function toNum(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return Number(String(v));
}

/**
 * Reads a number a person typed. "1,000" and "1,000.50" are thousands, "12,5" is 12.5.
 * Empty = null. Not a clear number = NaN (then show BAD_NUMBER, never save it as 0 or empty).
 */
export function typedNumber(v: unknown): number | null {
  const s = String(v ?? "").replace(/\s/g, "");
  if (!s) return null;
  if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(s)) return Number(s.replace(/,/g, ""));
  if (/^-?\d*[.,]?\d+$|^-?\d+[.,]$/.test(s)) return Number(s.replace(",", "."));
  return NaN;
}
export const BAD_NUMBER = "Please type a clear number, like 1000 or 12.5.";

/** Round to 2 decimals, half up. The tiny extra fixes float errors (83.325 is really 83.32499999...). */
export function round2(n: number) {
  return Math.round((n + Math.sign(n) * 1e-9) * 100) / 100 + 0; // "+ 0" makes 0 from -0 (it was shown as "-0.00")
}

export function formatMoney(amount: unknown, currency: string) {
  const n = toNum(amount);
  return `${(n % 1 ? WITH_CENTS : WHOLE).format(n)} ${currency}`;
}
// Speed: made one time, not again for each number on the screen.
const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const WITH_CENTS = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type PriceLine = {
  categoryId: string;
  mode: "ITEM" | "KG" | "FIXED";
  amount: number | null;
  weightKg?: number | null;
};

/** Price of one box. Returns null if there is no price, or the weight is missing for a per-kg price. */
export function boxPrice(line: PriceLine): number | null {
  if (line.amount == null) return null;
  if (line.mode === "KG") {
    if (!line.weightKg || line.weightKg <= 0) return null;
    return round2(line.amount * line.weightKg);
  }
  return round2(line.amount);
}
