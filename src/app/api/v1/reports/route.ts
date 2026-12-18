import { route } from "@/lib/api";
import { getFeatures } from "@/lib/features";
import { REPORT_TYPES } from "@/modules/reports/service";

// The reports this person can open. A report of a feature that is turned off is not shown.
export const GET = route({ perm: "reports.view", feature: "reports" }, async () => {
  const on = await getFeatures();
  return { types: REPORT_TYPES.filter((t) => !("feature" in t) || on[t.feature]) };
});
