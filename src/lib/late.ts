import { many } from "./plural";

/**
 * Easy words for how late an item is, counted from the end of its normal time:
 * "5 hours late", "3 days 4 hours late", or short "3d 4h late".
 * Just "Late" when the time is not known yet, or is less than 1 hour.
 */
export function lateText(normalEndAt: Date | string | null | undefined, short = false, now = Date.now()): string {
  const all = normalEndAt ? Math.floor((now - new Date(normalEndAt).getTime()) / 36e5) : 0;
  if (all < 1) return "Late";
  const days = Math.floor(all / 24);
  const hours = all % 24;
  const parts = short
    ? [days && `${days}d`, hours && `${hours}h`]
    : [days && many(days, "day"), hours && many(hours, "hour")];
  return `${parts.filter(Boolean).join(" ")} late`;
}
