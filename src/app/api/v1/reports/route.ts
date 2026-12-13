import { route } from "@/lib/api";
import { REPORT_TYPES } from "@/modules/reports/service";

export const GET = route({ perm: "reports.view", feature: "reports" }, async () => ({ types: REPORT_TYPES }));
