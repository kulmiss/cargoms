# Write in the activity log

Every change a person makes must be in the Activity Log: who, what, when, before and after.

```ts
await logActivity({
  user,
  action: "found.close",
  entity: "found",
  entityId: thing.id,
  summary: `Gave back: ${thing.what}`,
  ...diff(before, after),
  branchId: thing.branchId,
});
```

```code-of
src/lib/activity.ts # logActivity, diff
```

**Give the action an easy name.** Add one line to `ACTION` in `src/lib/activity-names.ts`:

```ts
"found.close": "Lost thing given back",
```

If you forget it, people see the code word.

**Changed values** also show in words. When you save a new kind of value, look at `src/lib/activity-values.ts`.

## Rules

- Write the log **after** the save worked, not before.
- `summary` is for people. Write the item code, the amount with the money type, and the name.
- `diff()` keeps only what changed. Do not save the whole row.
- Never put a password, a token or a key in it. The most dangerous names are taken out by itself, but do not trust only that.
- Nobody can change or delete a line, also not the super admin. Do not add a button for that.
- Work the system does by itself: leave out `user`. The name is then "System".

All actions: [the list](/reference/made/activity-names). The page for the owner: [Activity Log](/features/activity).
