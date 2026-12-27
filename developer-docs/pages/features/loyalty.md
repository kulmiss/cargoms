# Loyalty rewards

Every 10th shipment of a sender gets a discount. The owner can change the numbers.

| | |
| --- | --- |
| Where | On New shipment, Customers, and Settings > Loyalty |
| Right | `loyalty.remove` to take the discount away one time |
| On or off | Settings > Loyalty. Off at the start |
| Tables | `Customer.loyaltyCount`, `Customer.loyaltyUsed`, and `loyalty...` fields on `Shipment` |

<Picture src="settings-loyalty.webp" text="The settings: every how many shipments, and the levels." />

## The idea

Each customer has two numbers:

- `loyaltyCount`: shipments that counted
- `loyaltyUsed`: rewards that were used

Rewards earned = `loyaltyCount` divided by X, rounded down. If more are earned than used, the next shipment gets the discount. The counter never counts old shipments, so it is fast.

The **level** (Bronze, Silver, Gold) decides the percent.

```code-of
src/lib/loyalty.ts # nextReward, levelFor, rewardsEarned
```

## Rules

- Only the **sender** counts, in all branches together.
- A cancelled shipment does not count. Its reward comes back.
- A worker with the right can set the discount to 0, with a reason. The reward moves to the next shipment.
- A trip back does not count.
- Two shipments of the same person at the same moment get different numbers. `countNewShipment` adds 1 first, and this locks the row of the customer.
- If the discount changed since the screen showed it, the save stops.

## Files

`src/lib/loyalty.ts` has the pure math (easy to test: `tests/loyalty.test.ts`). `src/modules/loyalty/service.ts` works with the database.
