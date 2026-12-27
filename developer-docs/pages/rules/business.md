# Rules of the business

The owner decided these. They look small, but they are in the code in many places. **Ask the owner before you change one.** The full list with the reasons is `docs/DECISIONS.md`.

## What the company does

- From branch to branch. **No delivery to a home.**
- Private people send things. No accounts for companies.
- All goods fly with an airline as cargo. Each branch brings its own boxes to the airport and gets its own.
- No moving of items between two branches of the same city.
- One company uses one system. It is not made for many companies in one database.

## Money

- **No exchange rates.** Each money type is counted alone.
- A branch takes money only in the money of its own country.
- "Receiver pays" is priced in the money of the pickup country.
- The price is the same for everybody. Only two exceptions: a discount with a reason, and loyalty.
- **No storage fee** when somebody picks up late.
- Only the owner decides to give money back or to return an item, each time.
- Money given back comes from the branch that **took** it.
- A day that was confirmed in the money check is locked.
- Money out is always for today. Nothing is deleted, only "removed" with a reason.
- VAT is added on top of the price. An old item keeps its old VAT.

## Items

- One shipment can have many boxes. One code for all, one sticker for each box.
- Before it leaves, a worker can change it. Only a manager can cancel it.
- **Only the scan "In at branch" makes an item ready** and sends the message.
- An item that is ready for too long is asked about. It is never sent back by itself.
- A returned item gets a free trip back, with a new code.
- After 2 years an item is hidden from the lists. It can still be found.

## Pick up

- Needs the code **and** an ID card. The worker only looks at the ID. We save nothing about it.
- No signature.
- Another person may come only when the receiver said yes.

## Customers see little

- The tracking page shows steps, cities and dates. **No names, no phone numbers.**
- The message to the receiver does not say who sent it.
- No public price list.

## Workers

- One worker, one branch. Except roles that see all branches.
- Only the owner and the super admin add workers and change prices.
- Who leaves is turned off, not deleted. The history stays.
- Everything is in the Activity Log, and nobody can change it.
- Never lock a whole branch out at the login page.

## Messages

- Few and short, because each one costs money. WhatsApp first. If that does not work, SMS.

## "No offline mode"

The website does not work without internet, **on purpose**. Old numbers on the screen are dangerous for money and boxes. Only the driver app can wait for internet.
