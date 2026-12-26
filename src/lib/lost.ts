/** Lost = a manager marked it, and it did not come to the branch after that. */
export const isLost = (b: { lostAt: Date | string | null; branchInAt: Date | string | null }) =>
  !!b.lostAt && !b.branchInAt;

/** Only while the item is on the way. Before that it can be cancelled; after that every box is here or lost. */
export const LOST_STEPS = ["AT_AIRPORT", "FLYING", "ARRIVED"];
