# Help pages

| | |
| --- | --- |
| Page | `/help` |
| Code | `src/modules/help` |

<Picture src="help.webp" text="Help shows only what this person can do." />

The texts are in the code, not in the database. There is one file for each kind of person:

| File | For |
| --- | --- |
| `src/modules/help/topics-general.ts` | Everybody |
| `src/modules/help/topics-counter.ts` | Counter |
| `src/modules/help/topics-manager.ts` | Branch manager |
| `src/modules/help/topics-owner.ts` | Owner and super admin |
| `src/modules/help/topics-driver.ts` | Drivers |

`src/modules/help/content.ts` puts them together and shows only the right ones. The word `{{company}}` becomes the name of the company.

## Rules

- Change a feature? **Change its help too**, in the same pull request.
- A topic for a feature that is off does not show.
- Test `tests/help.test.ts` checks the texts.

How to add one: [Add a help topic](/how-to/add-a-help-topic).
