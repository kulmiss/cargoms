import { route, query, fail } from "@/lib/api";
import { listDrivers } from "@/modules/drivers/service";

// Drivers who work in a city (to pick one for a batch).
export const GET = route({ perm: "batches.manage", feature: "drivers" }, async ({ req }) => {
  const cityId = query(req).get("cityId");
  if (!cityId) fail(400, "Please pick the city.");
  return { drivers: await listDrivers(cityId!) };
});
