import { Gift, Star } from "lucide-react";
import { LOYALTY_COLORS, type LoyaltyColor } from "@/lib/loyalty";

/**
 * Small loyalty badge next to a customer: a star with the number of shipments, in the level color.
 * When a discount is ready, it is green with a gift: "10% off".
 */
export function LoyaltyBadge({ count, color, level, ready, percent, className }: { count: number; color?: string | null; level?: string | null; ready?: boolean; percent?: number; className?: string }) {
  if (ready && percent) {
    return (
      <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-700 px-2 py-0.5 text-xs font-semibold text-white ${className ?? ""}`} title={`Loyalty discount ready: ${percent}% off`}>
        <Gift className="h-3 w-3" aria-hidden /> {percent}% off<span className="sr-only"> (loyalty discount ready)</span>
      </span>
    );
  }
  if (!count) return null;
  const hex = LOYALTY_COLORS[(color ?? "") as LoyaltyColor]?.hex ?? "#64748b";
  const label = `${level ? `${level} level, ` : ""}${count} shipment${count === 1 ? "" : "s"} sent`;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold text-white ${className ?? ""}`} style={{ background: hex }} title={label}>
      <Star className="h-3 w-3 fill-current" aria-hidden /> {count}<span className="sr-only"> ({label})</span>
    </span>
  );
}
