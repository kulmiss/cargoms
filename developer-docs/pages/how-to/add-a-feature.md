# Add a feature

The owner can turn every feature on or off. So a new feature needs a switch.

## 1. The switch

Add it to `FEATURES` in `src/modules/registry.ts`:

```ts
{
  key: "found",
  name: "Lost and found",
  description: "Write down things people forgot at the branch.",
  needs: ["shipments"],
  defaultOn: false,
},
```

- `needs`: features it cannot work without. When one of them is off, this one is off too.
- `defaultOn: false`: it stays off until the owner turns it on. Good for a new feature that workers do not know yet.
- `core: true`: it can never be off. Do not use this for new features.

It shows on the Feature Switches page by itself.

## 2. The folder

Make one folder in `src/modules` with the name of the feature:

```
src/modules/found/
  service.ts    the rules and the database work
  ui/           parts of screens
```

Why `service.ts`? The route stays small, and a job or another feature can use the same rules.

## 3. Check the switch in every place

| Place | How |
| --- | --- |
| API | `route({ feature: "found" }, ...)` |
| Menu | `feature: "found"` in `src/components/nav.ts` |
| Part of another screen | `const { on } = useApp()` and `on("found")` |
| Background job | `if (!(await isOn("found"))) return "off";` |
| Server code | `isOn("found")` from `src/lib/features.ts` |
| Help topic | `feature: "found"` |
| Report | `feature: "found"` in `REPORT_TYPES` |

## 4. What happens when it is turned off in the middle?

Think about it before you write code. Example: "Refunds and returns" is off, and a paid item is cancelled. The question about the money is still made and waits. Money must not be forgotten because of a switch.

## 5. The rest

- [ ] Rights: [Add a right](/how-to/add-a-right)
- [ ] Tables: [Change the database](/how-to/change-the-database)
- [ ] Page: [Add a page](/how-to/add-a-page)
- [ ] Names in the Activity Log: [Write in the activity log](/how-to/write-in-the-activity-log)
- [ ] Help topic: [Add a help topic](/how-to/add-a-help-topic)
- [ ] Demo data in `prisma/seed-demo.ts`, so the demo website shows it
- [ ] Tests, also with the switch off
- [ ] A page in these docs: [Change these docs](/how-to/change-these-docs). GitHub shows a yellow note when a new folder in `src/modules` has no page.
- [ ] One line in `docs/DECISIONS.md`: what it does and why

More: [Feature switches](/how/switches).
