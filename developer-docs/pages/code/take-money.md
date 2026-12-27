# Take money

File: `src/modules/payments/service.ts`.

Money is taken in three places: when an item is saved, with the button "Take payment", and at pick up. All use the same functions.

## 1. Is this way of paying allowed?

```code-of
src/modules/payments/service.ts # checkPaymentType
```

## 2. Lock, and work out the open amount again

```code-of
src/modules/payments/service.ts # lockDue
```

`FOR UPDATE` locks the row of the item. Another person who wants to change it waits until we are done. Then we add up all payments **now**. What we read before the lock can be old.

## 3. Is it still the amount on the screen?

```code-of
src/modules/payments/service.ts # checkSeenDue
```

Why? The worker already has the money in the hand. If the price changed and we save the new amount, the cash box is wrong.

## 4. Save

```code-of
src/modules/payments/service.ts # recordPayment
```

`dayKey` is the money day in the time zone of the branch. The [money check](/code/money-day) uses it.

## All together

This is "Take payment":

```code-of
src/app/api/v1/shipments/[id]/pay/route.ts
```

## Never

- Never write `db.payment.create` in a new place. Use `recordPayment` or `giveMoneyBack`.
- Never change or delete a payment. To correct one, money goes back with a minus row.
- Never take the open amount from the browser as the truth. It is only for the comparison.
