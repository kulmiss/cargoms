# Background jobs

Some work has no click: send a message again, look for late items, warn the owner. The app does this by itself. There is no second program and no cron on the server.

## How it runs

Every minute the app looks at the list and runs what is due.

```code-of
src/modules/jobs.ts # runDue, runJobs, startJobs
```

- One run at a time. When a run is still busy, the next minute is skipped.
- One job that fails does not stop the others.
- The last result of each job is on the Watchdog page, in "System health".
- The times are kept in memory. After a restart, each job runs once, soon after the start. **So a job must never do harm when it runs one time more.**

## All jobs

| Job | Every | What it does | Code |
| --- | --- | --- | --- |
| `messages.retry` | 1 min | Sends failed messages again | `src/modules/messages/service.ts` |
| `outside.alerts` | 2 min | Looks for big problems, tells Telegram, says "I am alive" | `src/modules/outside-alerts/check.ts` |
| `summary.daily` | 5 min | The day in one Telegram message, at the hour the owner picked | `src/modules/outside-alerts/daily-summary.ts` |
| `health.check` | 5 min | Speed of the database, slow pages, errors. Cleans old rows | `src/modules/watchdog/jobs.ts` |
| `backup.report` | 10 min | Tells about a new backup, sends the file | `src/modules/outside-alerts/backup-report.ts` |
| `email.send` | 1 min | Sends the emails that wait | `src/modules/email/queue.ts` |
| `email.reports` | 5 min | Makes the morning, weekly and monthly report when it is time | `src/modules/email/reports.ts` |
| `email.version` | 1 hour | Tells the super admin about a new version | `src/modules/email/alerts.ts` |
| `email.clean` | 1 day | Removes emails older than 60 days from the list | `src/modules/email/queue.ts` |
| `late.check` | 15 min | Marks items that are slower than normal | `src/modules/watchdog/jobs.ts` |
| `watchdog.check` | 15 min | Looks for strange things: many cancels, big discounts | `src/modules/watchdog/jobs.ts` |
| `pickup.not_picked_up` | 30 min | Asks the owner about items that wait too long | `src/modules/pickup-jobs.ts` |
| `pickup.reminder` | 30 min | One message to the receiver, if the owner wants it | `src/modules/reminders.ts` |
| `money.check` | 30 min | Tells a branch that yesterday's money is not confirmed | `src/modules/money-check/open-days.ts` |
| `archive.old` | 1 day | Hides items older than two years from the lists | `src/modules/watchdog/jobs.ts` |

The first job is added in `src/modules/jobs.ts`. All others are in `src/modules/jobs-extra.ts`.

## Rules for a job

1. **Short.** Do not work for minutes. For many messages use `inLines` from `src/lib/lines.ts`: 5 at a time, and no new ones after 40 seconds.
2. **It may run twice.** Give alerts a `key`, so the same one does not come again.
3. **Check the feature switch** first.
4. **Let others work.** In a long loop call `await breathe()`.
5. **Return a short text**, like `"3 marked late"`. It shows on the Watchdog page.

To add one: [Add a background job](/how-to/add-a-job).

## Without a server that always runs

On a host like Vercel the app sleeps between requests. Then an outside clock must call `/api/v1/cron` every few minutes with the header `Authorization: Bearer <CRON_SECRET>`. It runs all jobs at once. The code is in `src/app/api/v1/cron/route.ts`.

To turn the jobs off on your computer, set `DISABLE_JOBS=true`.
