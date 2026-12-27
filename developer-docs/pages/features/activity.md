# Activity log

Who did what, when, at which branch, with old and new values.

| | |
| --- | --- |
| Page | `/activity` |
| Right | `activity.view` |
| API | `GET /activity` |
| Table | `ActivityLog` |

<Picture src="activity.webp" text="The log. A click shows old and new values." />

## Rules

- **Nobody can change or delete it.** The database itself stops it with a trigger. See [The database](/how/database).
- Every action that changes something writes one line.
- `logActivity` never stops your code.
- A branch manager sees only the own branch.
- Passwords and tokens never go into the log.

## A line

```ts
await logActivity({
  user,
  action: "money_out.add",
  entity: "money_out",
  entityId: row.id,
  summary: "Paid a cost: 850 ETB (Fuel)", // easy English, people read it
  before: undefined,
  after: { amount: 850 },
  branchId: b.id,
});
```

The easy names of actions are in `src/lib/activity-names.ts`. All of them: [All activity names](/reference/made/activity-names). How to add one: [Write in the activity log](/how-to/write-in-the-activity-log).

Files: `src/lib/activity.ts`, `src/lib/activity-names.ts`, `src/lib/activity-values.ts`.
