import type { Prisma } from "@prisma/client";

/** Closes the open "Not picked up" question of an item that does not wait at the branch any more. */
export function closeNotPickedUp(tx: Prisma.TransactionClient, where: Prisma.OwnerRequestWhereInput, note: string) {
  return tx.ownerRequest.updateMany({
    where: { ...where, type: "NOT_PICKED_UP", status: "WAITING" },
    // No decision: nobody had to choose. The list shows it as "Closed".
    data: { status: "YES", answeredBy: "System", answeredAt: new Date(), answerNote: note },
  });
}
