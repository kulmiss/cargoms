# Money out

A branch writes down costs (rent, fuel) and cash that was taken to the bank.

| | |
| --- | --- |
| Page | `/money-out` |
| Rights | `moneyout.view`, `moneyout.add` |
| Switch | `money_out` |
| API | `GET` and `POST /money-out`, `POST /money-out/:id/remove` |
| Table | `MoneyOut` with kind `COST` or `BANK` |

<Picture src="money-out.webp" text="Costs and money to the bank." />

This is a small and clean feature. It is a good first example to read: one page, two routes, one table. We follow it on [The life of one request](/how/request).

## Rules

- **Always for today.** Nobody can add something to a day that is over.
- Nothing is deleted. A wrong line is "removed" with a reason. It stays in the list with a line through it.
- A branch can remove only lines of today. People who see all branches can remove any line.
- Only cash can go to the bank.
- It does not change the money check. The report "Branch money left" uses it.
- The table has its own form key, so a second click saves nothing new.

## Files

`src/app/(app)/money-out/page.tsx`, `src/app/api/v1/money-out/route.ts`, `src/modules/money-out/service.ts`.
