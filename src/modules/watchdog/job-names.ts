// Easy names of the background jobs, for the Watchdog page. A new job in jobs-extra.ts needs a name here too.
export const JOB_NAMES: Record<string, string> = {
  "messages.retry": "Send messages again",
  "pickup.not_picked_up": "Find items not picked up",
  "pickup.reminder": "Remind receivers to pick up",
  "summary.daily": "Send the daily summary to Telegram",
  "money.check": "Find money that is not confirmed",
  "late.check": "Find late items",
  "watchdog.check": "Look for strange activity",
  "health.check": "Check system health",
  "archive.old": "Move old items to archive",
  "outside.alerts": "Send phone alerts (Telegram)",
  "backup.report": "Send the backup to Telegram",
  "email.send": "Send emails",
  "email.reports": "Send the reports by email",
  "email.version": "Tell about a new version by email",
  "email.clean": "Clean old emails",
};
