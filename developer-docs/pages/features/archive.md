# Archive of old items

A job runs one time a day. It hides items that are **older than 2 years and finished** (picked up, cancelled or returned).

- Hidden means: `Shipment.archived = true`. Nothing is deleted.
- Lists do not show them, so lists stay fast.
- The search and the reports still find them.
- The switch is `archive`.

The code is `archiveOld` in `src/modules/watchdog/jobs.ts`.
