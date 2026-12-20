// Small helpers for the data tables (no React here, so they are easy to test).

/** Page numbers to show. 0 = "…". Example: 1 … 4 5 6 … 20 */
export function pageNumbers(page: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const out: number[] = [1];
  const a = Math.max(2, page - 1),
    b = Math.min(pages - 1, page + 1);
  if (a > 2) out.push(0);
  for (let i = a; i <= b; i++) out.push(i);
  if (b < pages - 1) out.push(0);
  out.push(pages);
  return out;
}

/** Sort helper: numbers as numbers, text A to Z ("item 2" before "item 10"). Empty values go last. */
export function compare(a: unknown, b: unknown): number {
  const an = a == null || a === "",
    bn = b == null || b === "";
  if (an || bn) return an && bn ? 0 : an ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

/** All simple values of a row, for searching when no column says what to search. Ids are left out. */
export function rowText(r: unknown, depth = 0): string {
  if (r == null || depth > 2) return "";
  if (typeof r === "string" || typeof r === "number") return String(r);
  if (typeof r !== "object") return "";
  return Object.entries(r as Record<string, unknown>)
    .filter(([k]) => k !== "id" && !k.endsWith("Id"))
    .map(([, v]) => rowText(v, depth + 1))
    .join(" ");
}
