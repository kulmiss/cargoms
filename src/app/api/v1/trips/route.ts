import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { isLost } from "@/lib/lost";

// The driver's trips: batches to take to the airport, and batches to bring from the airport.
export const GET = route({ perm: "trips.drive", feature: "drivers" }, async ({ user }) => {
  const recent = new Date(Date.now() - 2 * 864e5);
  const mine = user.allBranches ? {} : null; // owners and super admins see all trips
  const batches = await db.batch.findMany({
    where: {
      OR: [
        {
          ...(mine ?? { driverOutId: user.id }),
          ...(mine ? { driverOutId: { not: null } } : {}),
          OR: [{ status: "AT_BRANCH" }, { status: "AT_AIRPORT", atAirportAt: { gte: recent } }],
        },
        {
          ...(mine ?? { driverInId: user.id }),
          ...(mine ? { driverInId: { not: null } } : {}),
          OR: [{ status: { in: ["AT_AIRPORT", "ARRIVED"] } }, { status: "DONE", doneAt: { gte: recent } }],
        },
      ],
    },
    orderBy: { createdAt: "asc" },
    include: {
      branch: { select: { name: true, address: true, phone: true, city: { select: { name: true } } } },
      shipments: {
        where: { status: { not: "CANCELLED" } },
        select: {
          code: true,
          status: true,
          destBranch: { select: { id: true, name: true, address: true } },
          boxes: { select: { airportOutAt: true, airportInAt: true, branchInAt: true, lostAt: true } },
        },
      },
    },
  });
  const cities = Object.fromEntries(
    (await db.city.findMany({ select: { id: true, name: true } })).map((c) => [c.id, c.name]),
  );
  const trips = [];
  for (const b of batches) {
    // A lost box is not in the trip. Before, a trip with a lost box was never "Done".
    for (const s of b.shipments) s.boxes = s.boxes.filter((x) => !isLost(x));
    const boxes = b.shipments.flatMap((s) => s.boxes);
    const base = {
      batchId: b.id,
      code: b.code,
      status: b.status,
      flightNumber: b.flightNumber,
      awbNumber: b.awbNumber,
      awbPhotoUrl: b.awbPhotoUrl,
      from: { branch: b.branch.name, address: b.branch.address, phone: b.branch.phone, city: b.branch.city.name },
      toCity: cities[b.toCityId],
      items: b.shipments.length,
      boxes: boxes.length,
      // Item codes for "Report damage" (only items not picked up yet).
      codes: b.shipments
        .filter((s) => !["PICKED_UP", "RETURNED"].includes(s.status))
        .map((s) => s.code)
        .sort(),
    };
    const isOut =
      (user.allBranches ? !!b.driverOutId : b.driverOutId === user.id) &&
      (b.status === "AT_BRANCH" || b.status === "AT_AIRPORT");
    const isIn = (user.allBranches ? !!b.driverInId : b.driverInId === user.id) && b.status !== "AT_BRANCH";
    if (isOut) {
      const scanned = boxes.filter((x) => x.airportOutAt).length;
      trips.push({ ...base, kind: "OUT" as const, scanned, done: b.status !== "AT_BRANCH" });
    }
    if (isIn) {
      const scanned = boxes.filter((x) => x.airportInAt).length;
      const stops = new Map<string, { name: string; address: string; boxes: number }>();
      for (const s of b.shipments) {
        const x = stops.get(s.destBranch.id) ?? { name: s.destBranch.name, address: s.destBranch.address, boxes: 0 };
        x.boxes += s.boxes.length;
        stops.set(s.destBranch.id, x);
      }
      trips.push({ ...base, kind: "IN" as const, scanned, done: scanned >= boxes.length, stops: [...stops.values()] });
    }
  }
  trips.sort((a, b) => Number(a.done) - Number(b.done));
  return { trips };
});
