# Add a setting

A setting is something the owner can change without a developer.

**1. The first value.** Add it to `DEFAULT_SETTINGS` in `src/lib/settings.ts`, with a short comment:

```ts
foundKeepDays: 90, // days we keep a found thing
```

The type comes from here. No database change is needed: the table `Setting` holds a name and a value. When nothing is saved, the first value counts.

**2. The check.** Add it to the Zod schema in `src/app/api/v1/settings/route.ts`. Give a smallest and a biggest value, and an easy text:

```ts
foundKeepDays: z.number().int().min(1, "Please type 1 day or more.").max(365, "365 days at most."),
```

Look at the settings next to it and write yours the same way.

**3. The box on the page.** Add it to the right tab in `src/modules/settings/ui`:

| File | Tab |
| --- | --- |
| `src/modules/settings/ui/branding.tsx` | Branding |
| `src/modules/settings/ui/rules.tsx` | Rules |
| `src/modules/settings/ui/loyalty.tsx` | Loyalty |
| `src/modules/settings/ui/tax.tsx` | TIN and VAT |
| `src/modules/settings/ui/texts.tsx` | Message texts |
| `src/modules/settings/ui/payments.tsx` | Payment types |
| `src/modules/settings/ui/login.tsx` | Login safety |
| `src/modules/settings/ui/decorations.tsx` | Decorations. Only the super admin sees it |
| `src/modules/settings/ui/twilio.tsx`, `src/modules/settings/ui/telegram.tsx`, `src/modules/settings/ui/phone-alerts.tsx`, `src/modules/settings/ui/email.tsx` | Keys. Only the super admin sees them |

For a number use `numberOrEmpty()` from `src/modules/settings/ui/shared.ts`. An empty box must not become 0.

**4. Use it.**

- On the server: `const s = await getSettings();` then `s.foundKeepDays`. It is kept in memory for 5 seconds, so you can call it often.
- On a screen: send it with the answer of the API that needs it.

**5. A name for the Activity Log.** Add it to the list `SETTING` in `src/lib/activity-names.ts`.

## Special cases

- **Only for the super admin?** Add the name, and what the others read when they try, to `SUPER_ADMIN_ONLY` in `src/app/api/v1/settings/route.ts`.
- **A different value for each country?** Save it with `changeSetting()`. Then two people who save at the same moment both keep their change.
- **A secret** (a key, a token)? Never put it in `DEFAULT_SETTINGS`. Lock it with `src/lib/secret-box.ts`, like `src/modules/outside-alerts/telegram-config.ts` does. Never send it back to the browser.
