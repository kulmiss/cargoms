import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { searchDigits } from "@/lib/phone";
import { codeSearch } from "@/modules/scan/parse";

// Fast searches for lists that belong to items (refunds and returns, damage reports) and to customers.

const LIMIT = 2000;

/**
 * The typed text is an item code, a name on the item, or a phone. Gives the rule for a list where each row has an item.
 * Speed: first find the items (indexed), then the rows of the list. Asking everything in one search made the
 * database read all items (0.2 to 0.4 seconds with 100,000 items).
 * If very many items or people match, the slow way is used (always right).
 */
export async function rowsWithItem(
  text: string,
  list: "requests" | "damages",
): Promise<{ shipmentId: { in: string[] } } | { shipment: Prisma.ShipmentWhereInput }> {
  const or: Prisma.ShipmentWhereInput[] = [
    { code: { contains: codeSearch(text) } },
    { senderName: { contains: text, mode: "insensitive" } },
    { receiverName: { contains: text, mode: "insensitive" } },
  ];
  // Phones live on the customer.
  const digits = searchDigits(text);
  if (digits.length >= 3) {
    const person: Prisma.CustomerWhereInput = { phone: { contains: digits } };
    const people = (await db.customer.findMany({ where: person, select: { id: true }, take: LIMIT + 1 })).map(
      (c) => c.id,
    );
    if (people.length > LIMIT) or.push({ sender: person }, { receiver: person });
    else if (people.length) or.push({ senderId: { in: people } }, { receiverId: { in: people } });
  }
  const items = await db.shipment.findMany({
    where: { OR: or, [list]: { some: {} } },
    select: { id: true },
    take: LIMIT + 1,
  });
  return items.length > LIMIT ? { shipment: { OR: or } } : { shipmentId: { in: items.map((i) => i.id) } };
}
