import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { isOn } from "@/lib/features";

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

export async function driverNames(ids: (string | null | undefined)[]) {
  const list = ids.filter(Boolean) as string[];
  if (!list.length) return {} as Record<string, string>;
  const rows = await db.user.findMany({ where: { id: { in: list } }, select: { id: true, name: true } });
  return Object.fromEntries(rows.map((r) => [r.id, r.name])) as Record<string, string>;
}
