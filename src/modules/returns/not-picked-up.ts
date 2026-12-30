import type { Prisma } from "@prisma/client";

/** Closes the open "Not picked up" question of an item that does not wait at the branch any more. */
export function closeNotPickedUp(tx: Prisma.TransactionClient, where: Prisma.OwnerRequestWhereInput, note: string) {
  return tx.ownerRequest.updateMany({
    where: { ...where, type: "NOT_PICKED_UP", status: "WAITING" },
    // No decision: nobody had to choose. The list shows it as "Closed".
    data: { status: "YES", answeredBy: "System", answeredAt: new Date(), answerNote: note },
  });
}

/**
 * Closes the open "Return it?" question of an item that cannot be returned any more
 * (it was cancelled or picked up). Before, the question waited for ever and "Yes" gave an error.
 */
export function closeReturnAsk(
  tx: Prisma.TransactionClient,
  shipmentId: string,
  note: string,
  status: "YES" | "NO" = "NO",
) {
  return tx.ownerRequest.updateMany({
    where: { shipmentId, type: "RETURN", status: "WAITING" },
    data: { status, answeredBy: "System", answeredAt: new Date(), answerNote: note },
  });
}
