import { route, query } from "@/lib/api";
import { smartReport } from "@/modules/reports/service";

export const GET = route({ perm: "reports.view", feature: ["reports", "smart_reports"] }, async ({ req, user }) => {
  const q = query(req);
  return smartReport(user, { type: "smart", from: q.get("from"), to: q.get("to"), branchId: q.get("branchId") });
});
