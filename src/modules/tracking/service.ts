import { db } from "@/lib/db";

// What the public may see. Never names or phones of sender and receiver.
export async function publicTrack(code: string) {
  const s = await db.shipment.findUnique({
    where: { code: code.toUpperCase().trim() },
    select: {
      id: true,
      code: true,
      status: true,
      createdAt: true,
      readyAt: true,
      pickedUpAt: true,
      originBranch: {
        select: {
          name: true,
          address: true,
          phone: true,
          lat: true,
          lng: true,
          city: { select: { name: true, country: { select: { name: true, timeZone: true } } } },
        },
      },
      destBranch: {
        select: {
          name: true,
          address: true,
          phone: true,
          lat: true,
          lng: true,
          city: { select: { name: true, country: { select: { name: true, timeZone: true } } } },
        },
      },
      batch: { select: { atAirportAt: true, arrivedAt: true } },
      returnTrip: { select: { code: true } },
      scans: { select: { step: true, at: true }, orderBy: { at: "asc" } },
    },
  });
  if (!s) return null;
  const first = (step: string) => s.scans.find((x) => x.step === step)?.at ?? null;
  const steps = [
    { key: "SAVED", label: "Saved at the branch", at: s.createdAt },
    { key: "AT_AIRPORT", label: "Given to the airline", at: s.batch?.atAirportAt ?? first("AIRPORT_OUT") },
    { key: "ARRIVED", label: "Arrived in the city", at: first("AIRPORT_IN") ?? s.batch?.arrivedAt ?? null },
    { key: "READY", label: "Ready to pick up", at: s.readyAt },
    { key: "PICKED_UP", label: "Picked up", at: s.pickedUpAt },
  ];
  return {
    code: s.code,
    status: s.status,
    /** Returned: the code of the trip back. */
    backCode: s.returnTrip?.code ?? null,
    boxes: await db.box.count({ where: { shipmentId: s.id } }),
    from: {
      city: s.originBranch.city.name,
      country: s.originBranch.city.country.name,
      branch: s.originBranch.name,
      address: s.originBranch.address,
      phone: s.originBranch.phone,
      lat: s.originBranch.lat,
      lng: s.originBranch.lng,
    },
    /** True: the item never left the sender's branch (cancelled, or returned before the flight). */
    atSender: !s.batch?.atAirportAt && !s.scans.some((x) => x.step !== "PICKED_UP" && x.step !== "BRANCH_OUT"),
    to: {
      city: s.destBranch.city.name,
      country: s.destBranch.city.country.name,
      branch: s.destBranch.name,
      address: s.destBranch.address,
      phone: s.destBranch.phone,
      lat: s.destBranch.lat,
      lng: s.destBranch.lng,
    },
    timeZone: s.destBranch.city.country.timeZone,
    steps,
  };
}
