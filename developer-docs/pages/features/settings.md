# Settings

| | |
| --- | --- |
| Page | `/settings` |
| Rights | `settings.manage`, `tax.manage`. Some tabs are only for the super admin |
| API | `/settings`, `/settings/tax`, `/settings/twilio`, `/settings/telegram`, `/settings/phone-alerts`, `/settings/email`, `/payment-types`, `/item-tags` |
| Table | `Setting`: one row for each key, the value is JSON |

<Picture src="settings.webp" text="Settings: branding." />

## The tabs

| Tab | What | Who |
| --- | --- | --- |
| Branding | Name, slogan, logo, login picture, color, words of customers | Owner |
| Rules | Forbidden items, max weight, days, reminder, calendar, auto logout, what goes to Telegram | Owner |
| Loyalty | [Loyalty rewards](/features/loyalty) | Owner |
| TIN and VAT | [Tax](/features/tax) | `tax.manage` |
| Message texts | Texts for customers | Owner |
| Payment types | Cash, banks, mobile money | Owner |
| Login safety | How many wrong passwords, how long locked | Super admin |
| Item tags | What can be inside a box, like "Clothes". Own table `ItemTag`, not the price category | Super admin |
| Decorations | [Holiday decorations](/features/decorations) | Super admin |
| Messages (Twilio) | Keys of Twilio | Super admin |
| Telegram | The bot and the people | Super admin |
| Email | [The email account, a test, the list of sent emails](/features/email) | Super admin |
| Driver phone alerts | Key of Firebase | Super admin |

<Picture src="settings-item-tags.webp" text="Settings: item tags." />

Each tab is one file in `src/modules/settings/ui`.

## All settings and their first values

```code-of
src/lib/settings.ts # DEFAULT_SETTINGS
```

- `getSettings()` gives all of them. A setting that nobody saved has the value from this list. So a new setting needs no change of the database.
- `saveSetting(key, value)` saves one.
- `changeSetting(key, change)` is for a setting with many parts, like tax by country. Two people who save at the same moment both keep their change.

Secrets are not in this list. They have their own files, so no page can send them by mistake.

To add one: [Add a setting](/how-to/add-a-setting).
