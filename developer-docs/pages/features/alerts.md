# Alerts (the bell)

Alerts are for **workers**. Messages are for **customers**. Do not mix them.

| | |
| --- | --- |
| Page | `/alerts`, and the bell at the top |
| API | `GET` and `POST /alerts`, `POST /alerts/:id` |
| Tables | `Alert`, `AlertRead` (who read what) |

<Picture src="alerts.webp" text="The list of alerts." />

## Make an alert

```ts
await addAlert({
  type: "damage",
  level: "warn", // info, warn, danger
  title: "Damage: ADD-48213",
  body: "The box is wet. Please decide.",
  link: "/damage?answer=" + id,
  permission: "damage.decide", // only people with this right
  branchId: null, // null = people who see all branches
  key: "damage:" + id, // the same key is not sent again for 24 hours
});
```

## Who sees it

| Field | Meaning |
| --- | --- |
| `userId` | Only this one person. Nobody else, also not the super admin |
| `branchId` | People of this branch, and people who see all branches |
| `branchId: null` | Only people who see all branches |
| `permission` | And they must have this right |
| `permission: SUPER_ADMIN_ONLY` | Only the super admin |

```code-of
src/lib/alerts.ts # alertWhere
```

## Rules

- `addAlert` never stops your code. When it fails, it only writes to the log.
- It gives `true` when the alert is new. Use this to send a Telegram message only once.
- A link with `?answer=<id>` opens the window to answer at once.
- The bell asks every 30 seconds. It stops counting at 100 and shows "99+".
