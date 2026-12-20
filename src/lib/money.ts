// Money. Each country's money is shown on its own. We never mix money types.

export function toNum(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return Number(String(v));
}

/** Round to 2 decimals, half up. The tiny extra fixes float errors (83.325 is really 83.32499999...). */
export function round2(n: number) {
  return Math.round((n + Math.sign(n) * 1e-9) * 100) / 100;
}

export function formatMoney(amount: unknown, currency: string) {
  const n = toNum(amount);
  return `${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} ${currency}`;
}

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
