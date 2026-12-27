# Give money back

File: `giveMoneyBack` in `src/modules/payments/service.ts`. It is called when the owner says yes to a refund.

## The rule

**The money goes back from the branch that took it, in the same payment type, the newest payment first.**

Example: the customer paid 300 in cash in Addis, then 200 with mobile money in Dire Dawa. The refund is 250.

| Step | From | Amount | Still to give |
| --- | --- | --- | --- |
| 1 | Dire Dawa, mobile money (newest) | 200 | 50 |
| 2 | Addis, cash | 50 | 0 |

Two minus rows are saved. Each branch gets an alert with its own amount.

```code-of
src/modules/payments/service.ts # giveMoneyBack
```

## Before that: the answer of the owner

```code-of
src/app/api/v1/requests/[id]/route.ts from "if (rq.type === \"REFUND\" && d.answer === \"YES\"" to "data: { paid: stillPaid } });"
```

- Under the lock we look how much is still paid. We never give back more.
- `stillPaid`: after a small refund (the price was made lower) the item is still paid.

## Who gets the minus

`userId` of the minus row is the worker who **asked** for the refund. So the minus shows in the line of this worker in the money check. The branch is the one that took the money.

## Tests

`tests/api/fixes-night-hunt.test.ts` and `tests/api/money.test.ts`.
