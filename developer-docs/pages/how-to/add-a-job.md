# Add a background job

First read [Background jobs](/how/jobs).

**1. Write the work** in the folder of the feature. It returns a short text:

```ts
export async function foundCleanup() {
  if (!(await isOn("found"))) return "off";
  const { foundKeepDays } = await getSettings();
  const old = new Date(Date.now() - foundKeepDays * 864e5);
  const r = await db.foundThing.updateMany({ where: { at: { lt: old }, closedAt: null }, data: { closedAt: new Date() } });
  return `${r.count} closed`;
}
```

**2. Put it in the list** in `src/modules/jobs-extra.ts`:

```ts
{ name: "found.cleanup", everyMin: 60, run: async () => (await import("./found/jobs")).foundCleanup() },
```

`await import` keeps the start of the app fast.

**3. Try it now**, without waiting. Set `CRON_SECRET` in `.env`, then:

```sh
CRON_SECRET="the text from .env"
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/v1/cron
```

This runs **all** jobs at once. The answer shows the text of each one. In a test, do the same.

**4. Look at Watchdog > System health.** The job is there with its last result.

## Check

- [ ] It does no harm when it runs two times in a row.
- [ ] It does nothing when the feature is off.
- [ ] It looks at a limited number of rows, not at the whole table.
- [ ] A time of day (like "after 10:00") is the time of the **branch**. Use the helpers in `src/lib/dates.ts`.
- [ ] It does not send the same message or alert again.
