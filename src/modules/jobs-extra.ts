// More background jobs, added by each module.
export function extraJobs(): { name: string; everyMin: number; run: () => Promise<unknown> }[] {
  const w = () => import("./watchdog/jobs");
  return [
    { name: "pickup.not_picked_up", everyMin: 30, run: async () => (await import("./pickup-jobs")).markNotPickedUp() },
    { name: "pickup.reminder", everyMin: 30, run: async () => (await import("./reminders")).sendReminders() },
    {
      name: "summary.daily",
      everyMin: 5,
      run: async () => (await import("./outside-alerts/daily-summary")).dailySummary(),
    },
    {
      name: "backup.report",
      everyMin: 10,
      run: async () => (await import("./outside-alerts/backup-report")).backupReport(),
    },
    {
      name: "money.check",
      everyMin: 30,
      run: async () => (await import("./money-check/open-days")).moneyCheckAlerts(),
    },
    { name: "late.check", everyMin: 15, run: async () => (await w()).lateCheck() },
    { name: "watchdog.check", everyMin: 15, run: async () => (await w()).watchdogCheck() },
    { name: "health.check", everyMin: 5, run: async () => (await w()).healthCheck() },
    { name: "outside.alerts", everyMin: 2, run: async () => (await import("./outside-alerts/check")).outsideCheck() },
    { name: "email.send", everyMin: 1, run: async () => (await import("./email/queue")).sendDue() },
    { name: "email.reports", everyMin: 5, run: async () => (await import("./email/reports")).emailReports() },
    { name: "email.version", everyMin: 60, run: async () => (await import("./email/alerts")).emailNewVersion() },
    { name: "email.clean", everyMin: 24 * 60, run: async () => (await import("./email/queue")).cleanEmails() },
    { name: "archive.old", everyMin: 24 * 60, run: async () => (await w()).archiveOld() },
  ];
}
