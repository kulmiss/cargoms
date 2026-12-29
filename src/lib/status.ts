// Status names and colors. Each step has its own color, so a long list is easy to read. Late is red.
type BadgeColor = "gray" | "blue" | "green" | "red" | "amber" | "purple" | "cyan" | "pink";

export const SHIPMENT_STATUS: Record<string, { label: string; color: BadgeColor; help: string }> = {
  SAVED: { label: "Saved", color: "gray", help: "Saved at the branch. Not in a flight batch yet." },
  IN_BATCH: { label: "In batch", color: "amber", help: "Put in a flight batch. Still at the branch." },
  AT_AIRPORT: { label: "At airport", color: "blue", help: "Given to the airline at the cargo terminal." },
  ARRIVED: { label: "Arrived", color: "cyan", help: "Arrived at the airport. On the way to the branch." },
  READY: { label: "Ready", color: "green", help: "At the pickup branch. Ready to pick up." },
  PICKED_UP: { label: "Picked up", color: "purple", help: "Given to the receiver." },
  CANCELLED: { label: "Cancelled", color: "red", help: "Cancelled by the branch manager." },
  RETURNED: { label: "Returned", color: "pink", help: "Sent back or returned to the sender." },
};

export const BATCH_STATUS: Record<string, { label: string; color: BadgeColor }> = {
  AT_BRANCH: { label: "At branch", color: "gray" },
  AT_AIRPORT: { label: "At airport", color: "blue" },
  ARRIVED: { label: "Arrived", color: "cyan" },
  DONE: { label: "At pickup branch", color: "green" },
};

/** The normal way of an item, for the step line on each item. */
export const STEPS = ["SAVED", "IN_BATCH", "AT_AIRPORT", "ARRIVED", "READY", "PICKED_UP"] as const;

/** Statuses where the item is still moving (not finished). */
export const OPEN_STATUSES = ["SAVED", "IN_BATCH", "AT_AIRPORT", "ARRIVED", "READY"] as const;
export const ON_THE_WAY = ["AT_AIRPORT", "ARRIVED"] as const;

/** Nobody has to pay for these any more: the item was cancelled, or it goes back. The "Not paid only" list skips them. */
export const NO_MORE_TO_PAY = ["CANCELLED", "RETURNED"];
