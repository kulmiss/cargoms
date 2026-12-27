# Alerts on Telegram

When something big breaks, nobody looks at a web page. So the owner gets a Telegram message.

| | |
| --- | --- |
| Settings | Settings > Telegram (only the super admin), and Settings > Rules for what is sent |
| Code | `src/modules/outside-alerts` |
| API | `/settings/telegram`, `/settings/telegram/chats`, `/watchdog/test-alert` |

## What is sent

| Message | Job |
| --- | --- |
| Database down, messages do not work, backup failed, disk full, many errors. And "fixed now" | `outside.alerts`, every 2 minutes |
| The daily backup worked, with the locked file | `backup.report` |
| The day in one message (off at the start) | `summary.daily` |
| Big discount, money given back, account locked | `watchdog.check` |
| Money of yesterday is not confirmed | `money.check` |

## How a problem is told

```mermaid
flowchart LR
  A["Collect facts"] --> B["findProblems()<br/>pure function"]
  B --> C{"New?"}
  C -->|yes| D["Send"]
  C -->|"no, older than 6 hours"| D
  C -->|"no"| E["Be quiet"]
  B --> F{"Gone?"}
  F -->|yes| G["Send: fixed now"]
```

`findProblems` in `src/modules/outside-alerts/problems.ts` gets facts and gives problems. It has no database, so it is easy to test.

The open problems are saved in the table `Setting` (`_openProblems`). So "fixed now" also comes after a restart.

## When the whole server is off

Then the app cannot send anything. So every 2 minutes it calls an outside checker (`HEARTBEAT_URL`), like healthchecks.io. When the calls stop, the outside checker tells the owner.

## Rules

- The token is locked in the database and never shown again.
- When the database is down, the app uses the last bot it knows. This is the most important alert.
- The backup file goes to **one person**, never to a group by itself, and only when it is locked with a password.
- Sending never throws an error.

The guide for the owner is `docs/ALERTS.md`.
