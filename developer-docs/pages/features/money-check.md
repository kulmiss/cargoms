# Daily money check

At the end of the day the manager counts the money. The system says what should be there. Then the day is locked.

| | |
| --- | --- |
| Page | `/money-check` |
| Rights | `moneycheck.do`, `moneycheck.view` |
| Switch | `money_check` |
| API | `GET` and `PUT /money-check`, `POST /money-check/confirm`, `GET /money-check/history` |
| Table | `MoneyCheck`: one row for each branch and day |

<Picture src="money-check.webp" text="One line for each worker, payment type and money type." />

## How it works

1. The system adds up the payments of this branch and this day. **One line = worker + payment type + money type.**
2. The manager counts and types the real amount in each line.
3. Bank and mobile money have a button "Same as should be". Cash has no such button, so nobody confirms without counting.
4. The manager confirms. The day is locked for ever.
5. Is there a difference? The owner gets a red alert.

## Rules

- A worker with 100 too much and a worker with 100 too little are a difference too, also when the total is right.
- A line can be a **minus** number, when money was given back.
- Money that comes after the confirm is "late". It shows separately and does not change the locked numbers.
- Two managers can count at the same time. Only the typed boxes are sent.
- The confirm stops when the money changed while counting.
- Money out is only shown here. It does not change the expected amount.

## Nobody confirmed

- From 16:00, Home asks to count today.
- From 10:00 the next day, the branch and the owner get an alert (`src/modules/money-check/open-days.ts`).
- "Past checks" shows the open days of the last 60 days at the top.

The code, step by step: [Close a money day](/code/money-day).

## Files

`src/modules/money-check/service.ts`, `src/app/(app)/money-check`, `src/app/api/v1/money-check`.
