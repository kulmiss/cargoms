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
| **Country** | Money types, time zone, phone rule (code and length) |
| **City** | The letters in the item code (`ADD`), the prices, the drivers |
| **Branch** | Name, address, phone, place on the map |

`src/lib/phone.ts` has a list of countries that we know (`KNOWN_COUNTRIES`), so the super admin only picks.

## Rules

- The code of a city has 3 letters. It is in every item code, so it must be right from the start.
- The city of a branch cannot be changed later.
- Nothing is deleted. A branch can be **turned off**: no new items, not on the customer website. Items on the way still arrive.
- The same is true for a city and a country.
