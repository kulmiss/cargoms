# Items not picked up

An item is ready, but nobody comes.

| | |
| --- | --- |
| Settings | Settings > Rules: "days before an item counts as not picked up" (14), "reminder after days" (0 = off) |
| Switch | `not_picked_up` |
| Jobs | `pickup.not_picked_up`, `pickup.reminder` |

## The reminder (off at the start)

After the picked number of days, the receiver gets **one** message: "Your item still waits for you". Only from 8:00 to 20:00 in the time of the branch. It is off because each message costs money. The code is `src/modules/reminders.ts`.

## The question to the owner

After 14 days a job marks the item (`notPickedUpAt`) and makes a question of type `NOT_PICKED_UP`. The owner answers on the page Refunds and returns:

- **Return it:** the trip back starts.
- **Keep it:** the item stays at the branch. The question does not come again.

The branch gets an alert to call the receiver. The code is `src/modules/pickup-jobs.ts`.

## Rules

- There is no extra price for waiting.
- The question closes by itself when the item is picked up.
- A trip back that nobody takes can only be kept. It cannot be returned again.
- The job takes the item first with an `updateMany`. So two runs never ask two times.
