# How to find a problem

## 1. Ask for the right things

- What did you do, and what did you see? The **exact words** on the screen. A photo is best.
- Which code, like `ADD-48213`?
- Which worker, which branch, what time?
- One person or everybody? One phone or all?

## 2. Follow this way

```mermaid
flowchart TD
  A[Somebody tells you a problem] --> B{Does /api/health say ok?}
  B -->|no| S[Problems on the server]
  B -->|yes| C{Everybody, or one person?}
  C -->|everybody| D{Since the last update?}
  D -->|yes| E[Look at the last pull requests]
  D -->|no| F[Watchdog, System health<br/>and the app log]
  C -->|one person| G{Is there a clear message<br/>on the screen?}
  G -->|yes| H[Search for this text in the code]
  G -->|no| I[Role, rights, branch, feature switch]
  H --> J[Activity Log for this code]
  I --> J
  J --> K[Do the same on the demo]
  K --> L[Write a test that is red]
  L --> M[Fix it]
```

## 3. The best tools

**Search for the text.** Every message on the screen is one text in the code. Copy a part that has no number or name in it:

```sh
git grep "Only cash can be taken to the bank"
```

You land on the line with the rule. This is the fastest way for most problems.

**The Activity Log.** Search for the code. You see who did what, in which order, with old and new values. Most "the system changed my price" questions end here.

**The app log on the server:**

```sh
docker compose logs --since 1h app
docker compose logs app 2>&1 | grep -i error | tail -50
```

A normal "no" (400, 403, 404) is not in the log. Only a real error is.

**Watchdog > System health.** Slow pages, errors for each hour, last result of each job.

**The browser.** F12, "Network". Look at the red line: the address, the status and the answer.

| Status | What it means |
| --- | --- |
| 400 | Something typed is wrong. The text says what |
| 401 | The login ended |
| 403 | No right, or the feature is off |
| 404 | Not there, or it belongs to another branch |
| 409 | A coworker was faster, or the amount changed |
| 429 | Too many tries |
| 500 | **Our bug.** It is in the app log |
| 503 | Very busy, or the database does not answer |

**When did it start?** `git log --oneline -- src/modules/scan` shows all changes in a folder. `git blame` shows why a line is there.

## 4. Look into the database

On your computer: `npx prisma studio`. On the server only with `SELECT`:

```sql
SELECT code, status, "destBranchId", total, currency FROM "Shipment" WHERE code = 'ADD-48213';
```

Names of tables and columns with big letters need `"quotes"`. All tables: [the list](/reference/made/database).

## 5. Fix it so it stays fixed

1. Make it happen on the demo or in the test app.
2. Write a test that is **red** because of it.
3. Fix the code. The test is green.
4. Look for the same mistake in other places. It is there more often than you think.
5. Write a comment "Before, ..." if the next person could make the mistake again.
