import { route, query, fail } from "@/lib/api";
import { can } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { isOn } from "@/lib/features";
import { REPORT_TYPES, buildReport } from "@/modules/reports/service";
import { reportToPdf, reportToXlsx } from "@/modules/reports/export";

export const GET = route({ perm: "reports.view", feature: "reports" }, async ({ req, user, params }) => {
  const meta = REPORT_TYPES.find((t) => t.key === params.type);
  if (!meta) fail(404, "This report does not exist.");
  if ("feature" in meta! && !(await isOn(meta.feature))) fail(403, "This part of the system is turned off.");
  const q = query(req);
  const report = await buildReport(user, {
    type: params.type,
    from: q.get("from"),
    to: q.get("to"),
    branchId: q.get("branchId"),
  });
  const format = q.get("format");
  if (!format) return report;
  if (!can(user, "reports.export")) fail(403, "You are not allowed to download reports.");
  const s = await getSettings();
  await logActivity({
    user,
    action: "report.download",
    entity: "report",
    entityId: params.type,
    summary: `Downloaded "${report.title}" (${format.toUpperCase()}) ${report.from} to ${report.to}`,
  });
  if (format === "xlsx") return reportToXlsx(report, s.branding.name, s.calendar);
  if (format === "pdf") return reportToPdf(report, s.branding.name, s.calendar);
  fail(400, "Bad file type.");
});
