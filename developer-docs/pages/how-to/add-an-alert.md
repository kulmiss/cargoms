# Add an alert

There are three kinds. Pick the right one.

| Kind | Who sees it | Use it for |
| --- | --- | --- |
| **Bell alert** | Workers, in the app | Something to do: "Damage to decide" |
| **Watchdog alert** | Owner and super admin | Something strange: "A big discount" |
| **Telegram alert** | The phones in Settings > Telegram | The system is broken, or money left |

## A bell alert

```ts
await addAlert({
  type: "found",
  title: "A found thing waits for 30 days",
  body: "Black bag, found on 3 Dec 2026",
  level: "warn",
  link: "/found",
  branchId: thing.branchId,
  permission: "found.view",
  key: `found:${thing.id}`,
  onceHours: 24 * 30,
});
```

```code-of
src/lib/alerts.ts # AlertInput, addAlert
```

- `branchId`: people of this branch see it. `null` = only people who see all branches.
- `permission`: only people with this right.
- `userId`: only this one person, like a driver.
- `key` and `onceHours`: the same alert does not come again in this time. **A job must always give a key.**
- `link`: one tap opens the right place. For a question use `?answer=<id>`. The page opens the answer window by itself (`src/lib/use-answer-link.ts`).

The new type needs nothing else. If owners see too many of the same alert (one for each branch), look at `alertWhere` in the same file.

## A Watchdog alert

Add the check to `watchdogCheck` in `src/modules/watchdog/jobs.ts`, next to the other checks. The big Telegram ones (money given back, big discount, locked account) are picked there too.

## A Telegram alert for a broken system

Collect the fact in `src/modules/outside-alerts/check.ts`. Write the rule and the words in `findProblems` in `src/modules/outside-alerts/problems.ts`. This file has no database in it, so you can test it fast: `tests/outside-alerts.test.ts`.

The system does the rest by itself: it says it one time, says it again every 6 hours, and says "fixed now" at the end.

Add the new line to the table in `docs/ALERTS.md`.

## An alert on the phone of a driver

Use `tellDriver` in `src/modules/drivers/service.ts`. It makes a bell alert for this one driver **and** rings the phone. A normal `addAlert` does not ring. The driver app shows only alerts with the type `trip`. See [Alerts on the phone](/driver-app/push).

::: tip Fewer is better
If a person gets 30 alerts each day, the person reads none. Ask: what will the person **do** when this comes? No answer means no alert.
:::
