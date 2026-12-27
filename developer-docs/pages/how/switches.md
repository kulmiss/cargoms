# Feature switches

The super admin can turn features on and off on the page Feature Switches. It works at once, without a restart. It works for the whole company, not for one branch.

## The list

All features are in `src/modules/registry.ts`:

```code-of
src/modules/registry.ts # FeatureDef
src/modules/registry.ts from "export const FEATURES" to "contact_buttons"
```

- `core: true`: always on. Login, shipments, places, workers, settings and the Activity Log.
- `needs`: other features this one cannot work without.
- `defaultOn: false`: off until somebody turns it on.

All of them are on [All features](/reference/made/features).

## Features that need each other

```mermaid
flowchart LR
  D["Driver app"] --> DR["Drivers"]
  DR --> B["Flight batches"]
```

- Turn **on** a feature: everything it needs goes on too.
- Turn **off** a feature: everything that needs it goes off too.

The page asks first and shows what else will change. This is `planSwitch`, then `applySwitch`, in `src/lib/features.ts`. Each change is kept in the table `FeatureSwitchChange`.

## How to check a switch

| Where | How |
| --- | --- |
| API | `route({ feature: "money_out" }, ...)` |
| Other server code | `if (await isOn("money_out")) ...` |
| Screen | `const { on } = useApp()`, then `on("money_out")` |
| Menu | `feature: "money_out"` in `src/components/nav.ts` |

The answers are kept for 3 seconds, so you can ask as often as you like.

## Rules when you write code

1. **The rest must still work** when your feature is off. Think about it for each place that uses it.
2. **Data is never deleted.** When the feature comes back, everything is there again.
3. **Money is never forgotten.** Example: a paid item is cancelled while "Refunds and returns" is off. The question to the owner is still made. It waits until the feature is on.
4. **Do not show a link** to a page that is off. Use `useCanOpen()`.
