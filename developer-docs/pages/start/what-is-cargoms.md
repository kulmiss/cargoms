# What is CargoMS?

CargoMS is the system of a cargo company. The company sends items (boxes) from one branch to another branch by airplane. Most branches are in Ethiopia. Some can be in countries near it.

A person brings a box to a branch. The company flies it to another city. Another person picks it up at a branch there. **There is no delivery to a house.**

## The story of one box

```mermaid
flowchart LR
  A["Counter<br/>saves the item,<br/>prints stickers"] --> B["Manager<br/>puts it in a<br/>flight batch"]
  B --> C["Driver<br/>gives it to<br/>the airline"]
  C --> D["Airplane<br/>flies"]
  D --> E["Driver<br/>takes it from<br/>the airport"]
  E --> F["Pickup branch<br/>scans it in"]
  F --> G["Receiver<br/>picks it up<br/>with code and ID"]
```

1. **Save.** A counter worker types the sender, the receiver and the boxes. The system works out the price. It prints one receipt, and one sticker with a QR code for each box.
2. **Batch.** The branch manager puts items for the same city on one list. We call this list a **flight batch**.
3. **To the airport.** A driver takes the boxes and scans each one when the airline gets it.
4. **From the airport.** A driver in the other city takes the boxes and brings them to the pickup branch.
5. **Scan in.** The pickup branch scans each box. When all boxes of the item are there, the receiver gets a message.
6. **Pick up.** The receiver shows the code and an ID card. The worker presses Done.

The sender or the receiver can pay. They can pay with cash, a bank transfer or mobile money.

## Who uses it

| Person | What they do | What they see |
| --- | --- | --- |
| Super admin | Sets up the system | Everything |
| Owner | Prices, workers, reports, says yes or no to refunds | All branches |
| Branch manager | Runs one branch: batches, money check, discounts | Only the own branch |
| Counter worker | Saves items, takes money, gives items out | Only the own branch |
| Driver | Takes boxes to the airport and back | Only the own trips |
| Customer | Follows an item on the website | Only the steps of one item, no names |

These are the ready-made roles. The owner can also make new roles. See [Who may do what](/how/access).

## The parts

<Picture src="home.webp" text="The staff website. This is the Home page of the owner." />

- **Staff website.** For all workers. It works on computers and phones.
- **Customer website.** For everybody. Track an item, find a branch.
- **Driver app.** An Android app for drivers. It works without internet too.
- **Background jobs.** Work that the server does by itself: send messages, look for late items, look for problems.

All of this is **one project** in one code folder. Only the driver app is a second program (Flutter), in `mobile/driver`.

## Five ideas that explain most of the code

1. **Speed first.** People stand at a counter and wait. Every page must feel instant. But speed never removes a feature.
2. **Money must be right.** The system stops a save when the amount on the screen is not the newest one. It never saves money two times.
3. **Easy English.** Every button, message and error uses simple words.
4. **Every feature has a switch.** The super admin can turn a feature off. The rest must still work.
5. **Everything is written down.** The Activity Log keeps who did what, and when. Nobody can change it.

## Next

Run the system on your computer: [Day 1](/start/first-day). Then read [The big picture](/how/big-picture).
