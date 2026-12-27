import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { isOn } from "@/lib/features";
import { addAlert } from "@/lib/alerts";
import { logActivity } from "@/lib/activity";
import { pushToDriver } from "@/modules/push/service";
import type { CurrentUser } from "@/lib/auth";

const TRIP_ALERT = {
  NEW: { level: "info", title: "New trip" },
  CHANGED: { level: "warn", title: "Your trip changed" },
  CANCELLED: { level: "danger", title: "Trip cancelled" },
} as const;

/** An alert for one driver about one trip. by = who did it (nobody gets an alert about their own click). */
export async function tellDriver(
  driverId: string | null | undefined,
  what: keyof typeof TRIP_ALERT,
  batchCode: string,
  body: string,
  by?: { id: string },
) {
  if (!driverId || driverId === by?.id) return;
  const { level, title } = TRIP_ALERT[what];
  await addAlert({ type: "trip", level, title: `${title}: ${batchCode}`, body, link: "/trips", userId: driverId });
  // The branch manager does not wait for Google.
  void pushToDriver(driverId, `${title}: ${batchCode}`, body);
}

/** Items left a batch that did not leave yet (taken out, cancelled or returned): the driver may have the boxes already. */
export async function tellItemsLeft(batchId: string, codes: string[], by: { id: string }) {
  const b = await db.batch.findUnique({ where: { id: batchId }, select: { code: true, driverOutId: true } });
  if (b && codes.length)
    await tellDriver(b.driverOutId, "CHANGED", b.code, `Do not take: ${codes.join(", ")}. Leave it at the branch.`, by);
}

/** Drivers who work in a city (their home branch is in that city). */
export async function listDrivers(cityId: string) {
  return db.user.findMany({
    where: { active: true, branch: { cityId }, role: { isSuperAdmin: false, permissions: { has: "trips.drive" } } },
    select: { id: true, name: true, phone: true },
    orderBy: { name: "asc" },
  });
}

/** Checks that this person is a driver in this city. */
export async function checkDriver(driverId: string | null | undefined, cityId: string) {
  if (!driverId) return null;
  const ok = (await listDrivers(cityId)).some((d) => d.id === driverId);
  if (!ok) fail(400, "This driver does not work in this city.");
  return driverId;
}

/** If a city has only one driver, he is picked by himself. */
export async function onlyDriver(cityId: string) {
  if (!(await isOn("drivers"))) return null;
  const list = await listDrivers(cityId);
  return list.length === 1 ? list[0].id : null;
}

/**
 * After a worker or a role changed: a driver who was turned off, moved to another city, or is no driver any more
 * comes off the trips that are not finished. Before, the trip stayed with somebody who could not open it, and nobody
 * was told. The branch gets an alert to pick a new driver.
 */
export async function freeLostTrips(user: CurrentUser) {
  const open = await db.batch.findMany({
    where: {
      OR: [
        { status: "AT_BRANCH", driverOutId: { not: null } },
        { status: { not: "DONE" }, driverInId: { not: null } },
      ],
    },
    select: {
      id: true,
      code: true,
      status: true,
      branchId: true,
      toCityId: true,
      driverOutId: true,
      driverInId: true,
      branch: { select: { cityId: true } },
      shipments: { select: { destBranchId: true }, distinct: ["destBranchId"] },
    },
  });
  if (!open.length) return;
  const names = await driverNames(open.flatMap((b) => [b.driverOutId, b.driverInId]));
  const inCity = new Map<string, Set<string>>();
  const worksIn = async (cityId: string, id: string) => {
    if (!inCity.has(cityId)) inCity.set(cityId, new Set((await listDrivers(cityId)).map((d) => d.id)));
    return inCity.get(cityId)!.has(id);
  };
  for (const b of open)
    for (const side of ["OUT", "IN"] as const) {
      const field = side === "OUT" ? "driverOutId" : "driverInId";
      const id = b[field];
      if (!id || (side === "OUT" && b.status !== "AT_BRANCH")) continue;
      if (await worksIn(side === "OUT" ? b.branch.cityId : b.toCityId, id)) continue;
      const won = await db.batch.updateMany({ where: { id: b.id, [field]: id }, data: { [field]: null } });
      if (!won.count) continue;
      await tellDriver(id, "CANCELLED", b.code, "This trip is not yours any more.", user);
      const where = side === "OUT" ? "takes it to the airport" : "collects it at the airport";
      await logActivity({
        user,
        action: "batch.driver",
        entity: "batch",
        entityId: b.id,
        summary: `${b.code}: no driver ${where} (${names[id] ?? "the driver"} does not drive here any more)`,
        before: { [field]: id },
        after: { [field]: null },
        branchId: b.branchId,
      });
      for (const branchId of side === "OUT" ? [b.branchId] : b.shipments.map((s) => s.destBranchId))
        await addAlert({
          type: "batch",
          level: "warn",
          title: `Batch ${b.code} needs a new driver`,
          body: `${names[id] ?? "The driver"} does not drive here any more. Please pick who ${where}.`,
          link: `/batches/${b.id}`,
          branchId,
          permission: "batches.manage",
        });
    }
}

export async function driverNames(ids: (string | null | undefined)[]) {
  const list = ids.filter(Boolean) as string[];
  if (!list.length) return {} as Record<string, string>;
  const rows = await db.user.findMany({ where: { id: { in: list } }, select: { id: true, name: true } });
  return Object.fromEntries(rows.map((r) => [r.id, r.name])) as Record<string, string>;
}
