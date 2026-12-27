# Watchdog

It looks for strange things and for problems of the system.

| | |
| --- | --- |
| Page | `/watchdog` |
| Right | `watchdog.view` |
| Switches | `watchdog` (needs `activity`), `late_alerts` |
| API | `GET /watchdog`, `POST /watchdog/test-alert` |
| Tables | `Alert`, `HealthCheck`, `RequestStat` |

<Picture src="watchdog.webp" text="Strange activity and system health." />

## Strange activity (every 15 minutes)

| What | When | Telegram too |
| --- | --- | --- |
| Many cancels | One worker cancels 3 or more items in 24 hours | |
| Big discount | More than 20% | yes |
| Login at night | From 22:00 to 6:00 local time | |
| Money given back | Each time | yes |
| Prices changed | Each time | |
| Account locked | After too many wrong passwords | yes |
| Money difference | From the money check | |

It reads the Activity Log. So if you add a new action that can be bad, log it well.

## Late items (every 15 minutes)

For each route we know the normal time: the middle value of the last 60 days, from saved to ready. An item is late when it takes longer than **normal × 1.5** (Settings: `lateFactor`). With fewer than 5 items on a route, the normal time is 72 hours. An item is never late in its first 6 hours.

```code-of
src/modules/watchdog/jobs.ts # routeTimes
```

## System health (every 5 minutes)

- How fast the database answers
- Slow requests (more than 1.5 seconds) and errors
- The daily backup and the second copy
- The last result of each background job

## Files

`src/modules/watchdog/jobs.ts` has all jobs. `src/lib/health.ts` collects the times of requests. `src/lib/backup.ts` reads the note of the backup.
