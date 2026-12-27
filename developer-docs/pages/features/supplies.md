# Branch supplies

Bags, tape, pens. The owner sends them to branches. The branches use them. The system counts.

| | |
| --- | --- |
| Page | `/supplies` |
| Rights | `supplies.view`, `.ask`, `.change`, `.alerts`, `.send`, `.items` |
| Switch | `supplies` |
| API | everything under `/supplies` |
| Tables | `SupplyItem`, `SupplyStock`, `SupplyMove`, `SupplySend`, `SupplyAsk` |

<Picture src="supplies.webp" text="How many of each thing the branches have." />

## Two kinds

- **Per shipment** (`SHIPMENT`): the worker picks it on the New shipment form, like bags. The count goes down with the save.
- **By hand** (`HAND`): somebody presses "Use", like tape and pens.

## How counts change

| What | Who |
| --- | --- |
| Give: the count of the branch goes up at once | Owner |
| Use, or a new shipment: goes down | Branch |
| Count again, count all: the real number | Branch |

Each change is one row in `SupplyMove`. So the history always explains the count.

A branch can **ask** the owner. The owner gives the things, or says no. Branches never ask each other.

## Rules

- All changes go through `changeCount` in `src/modules/supplies/service.ts`. It locks the row, so two changes never lose each other.
- **The count may go below 0.** We never stop a customer because of a bag.
- When the count is low, people with `supplies.alerts` get an alert, one time a day.
- "Count all" starts with empty boxes. So nobody can press Save without counting.
