import { Gift, Star } from "lucide-react";
import { LOYALTY_COLORS, type LoyaltyColor } from "@/lib/loyalty";

/**
 * Small, quiet loyalty badge next to a customer: an outlined pill with a star (in the level color) and the number of shipments.
 * When a discount is ready, it has a green outline and a gift: "10% off".
 */
export function LoyaltyBadge({
  count,
  color,
  level,
  ready,
  percent,
  className,
}: {
  count: number;
  color?: string | null;
  level?: string | null;
  ready?: boolean;
  percent?: number;
  className?: string;
}) {
  const base =
    "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 text-[11px] font-medium leading-5";
  if (ready && percent) {
    return (
      <span
        className={`${base} border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 ${className ?? ""}`}
        title={`Loyalty discount ready: ${percent}% off`}
      >
        <Gift className="h-3 w-3" aria-hidden /> {percent}% off
        <span className="sr-only"> (loyalty discount ready)</span>
      </span>
    );
  }
  if (!count) return null;
  const key = (color ?? "") as LoyaltyColor;
  const hex = LOYALTY_COLORS[key]?.hex ?? "#64748b";
  const label = `${level ? `${level} level, ` : ""}${count} shipment${count === 1 ? "" : "s"} sent`;
  return (
    <span
      className={`${base} border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-200 ${className ?? ""}`}
      title={label}
    >
      {/* The "black" level is too dark to see on a dark page, so it turns light there. */}
      <Star
        className={`h-3 w-3 fill-current ${key === "black" ? "dark:!text-slate-300" : ""}`}
        style={{ color: hex }}
        aria-hidden
      />{" "}
      {count}
      <span className="sr-only"> ({label})</span>
    </span>
  );
}
