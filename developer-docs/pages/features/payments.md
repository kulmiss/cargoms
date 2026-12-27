# Payments

| | |
| --- | --- |
| Where | New shipment, Pick up, and the panel of a shipment |
| Right | `payments.take` |
| Tables | `Payment`, `PaymentType` |

## The idea

Each time money moves, one row is saved in `Payment`. Money that goes back is a row with a **minus** amount. Nothing is changed or deleted later.

```
open amount = total of the shipment − all its payments
```

Each row keeps: the branch, the worker, the payment type, the money type, the photo, and the **money day** (`dayKey`) in the time zone of the branch. The [money check](/features/money-check) adds up these rows.

## Payment types

Made in Settings > Payment types. Kinds: cash, bank, mobile money. A type can belong to one country. It can ask for a photo of the payment.

## Rules

1. **A branch takes only the money of its own country.**
2. **The open amount is worked out again under a lock** before a payment is saved (`lockDue`).
3. **The amount on the screen must still be right** (`checkSeenDue`). If not: 409, and the worker sees the new amount.
4. **Money goes back from the branch that took it, in the same way** (`giveMoneyBack`).

Read the code: [Take money](/code/take-money) and [Give money back](/code/give-money-back).

## Files

`src/modules/payments/service.ts` is the only place that makes `Payment` rows. Keep it like this.
