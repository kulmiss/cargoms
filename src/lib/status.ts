// Status names and colors. Colors: saved gray, on the way blue, ready green, late red.
type BadgeColor = "gray" | "blue" | "green" | "red" | "amber" | "purple";

export const SHIPMENT_STATUS: Record<string, { label: string; color: BadgeColor; help: string }> = {
  SAVED: { label: "Saved", color: "gray", help: "Saved at the branch. Not in a flight batch yet." },
  IN_BATCH: { label: "In batch", color: "gray", help: "Put in a flight batch. Still at the branch." },
  AT_AIRPORT: { label: "At airport", color: "blue", help: "Given to the airline at the cargo terminal." },
  FLYING: { label: "Flying", color: "blue", help: "On the plane." },
  ARRIVED: { label: "Arrived", color: "blue", help: "Arrived at the airport. On the way to the branch." },
  READY: { label: "Ready", color: "green", help: "At the pickup branch. Ready to pick up." },
  PICKED_UP: { label: "Picked up", color: "purple", help: "Given to the receiver." },
  CANCELLED: { label: "Cancelled", color: "red", help: "Cancelled by the branch manager." },
  RETURNED: { label: "Returned", color: "amber", help: "Sent back or returned to the sender." },
};

export const BATCH_STATUS: Record<string, { label: string; color: BadgeColor }> = {
  AT_BRANCH: { label: "At branch", color: "gray" },
  AT_AIRPORT: { label: "At airport", color: "blue" },
  FLYING: { label: "Flying", color: "blue" },
  ARRIVED: { label: "Arrived", color: "blue" },
  DONE: { label: "At pickup branch", color: "green" },
};

/** Statuses where the item is still moving (not finished). */
export const OPEN_STATUSES = ["SAVED", "IN_BATCH", "AT_AIRPORT", "FLYING", "ARRIVED", "READY"] as const;
export const ON_THE_WAY = ["AT_AIRPORT", "FLYING", "ARRIVED"] as const;
