# Countries, cities, branches

| | |
| --- | --- |
| Page | `/places` |
| Rights | `branches.manage` (owner), `countries.manage` (super admin) |
| API | `/countries`, `/cities`, `/branches` |
| Tables | `Country`, `City`, `Branch` |

<Picture src="places.webp" text="Branches with their city and phone." />

## What each one decides

| Thing | Decides |
| --- | --- |
| **Country** | Money types, time zone, phone rule (code and length, like 9, or 10 to 11) |
| **City** | The letters in the item code (`ADD`), the prices, the drivers |
| **Branch** | Name, address, phone, place on the map |

## Add or change a country

Only the super admin. **Add country** has a search box: type a name or a phone code, and pick. The form is then filled in, and every value can still be changed. **Change** is in the row of each country.

<Picture src="add-country.webp" text="Type a part of the name, and pick the country." />

- The list of all countries is in `src/lib/countries.ts` (`KNOWN_COUNTRIES`). **It only fills in the form.** What counts is the row in the table `Country`.
- Some countries have more than one phone length. Then `phoneLength` is the smallest and `phoneLengthMax` the biggest. Empty means one length only.
- **A money type that is in use cannot be taken away.** Items or "money out" need it: else no branch could take or give back that money.
- A big country has more than one time zone. The list has the main one.

The same checks are used for "Add" and "Change": `src/modules/countries/rules.ts`. The window is in `src/modules/countries/countries.tsx`.

::: warning Money with 3 numbers after the dot
We keep 2 numbers after the dot. Kuwait, Bahrain, Oman, Jordan, Tunisia, Libya and Iraq have 3. Prices there must be round, like 1.25.
:::

## Rules

- The code of a city has 3 letters. It is in every item code, so it must be right from the start.
- The city of a branch cannot be changed later.
- Nothing is deleted. A branch can be **turned off**: no new items, not on the customer website. Items on the way still arrive.
- The same is true for a city and a country.
