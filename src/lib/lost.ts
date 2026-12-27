/** Lost = a manager marked it, and it did not come to the branch after that. */
export const isLost = (b: { lostAt: Date | string | null; branchInAt: Date | string | null }) =>
  !!b.lostAt && !b.branchInAt;

/** The reason on an item that was closed because every box is lost. */
export const ALL_LOST = "All boxes are lost.";

/** Every box is lost: the item is closed as cancelled, and the screens say "Lost". */
export const isAllLost = (s: { status: string; cancelReason: string | null }) =>
  s.status === "CANCELLED" && s.cancelReason === ALL_LOST;

/** Only while the item is on the way. Before that it can be cancelled; after that every box is here or lost. */
export const LOST_STEPS = ["AT_AIRPORT", "FLYING", "ARRIVED"];
