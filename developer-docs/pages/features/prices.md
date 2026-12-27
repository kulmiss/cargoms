# Prices

| | |
| --- | --- |
| Page | `/prices` |
| Right | `prices.manage` (owner and super admin) |
| API | `/prices`, `/prices/copy`, `/prices/change-all`, `/prices/route-prices`, `/categories` |
| Tables | `Category`, `RoutePrice` |

<Picture src="prices.webp" text="The prices of one route." />

## How a price is made

One price belongs to: **from city + to city + category + money type.**

Each category has a mode:

| Mode | Price of a box | Example |
| --- | --- | --- |
| `ITEM` | one price for a box | Small box |
| `KG` | price × weight. The weight is a must | Large box |
| `FIXED` | one fixed price for a thing | Passport, laptop |

The code: [Work out a price](/code/price).

## What the owner can do

- Type the prices of one route.
- Copy all prices to another route, or to the way back.
- **Change all prices** by a percent, with rounding.

## Rules

- No price for a route and category? Then such an item cannot be saved on this route.
- A new price never changes saved items.
- "Change all" shows the new prices first and gives a **stamp**. The save needs this stamp. If any price changed in the meantime, or somebody presses two times, nothing is saved. So 5% is never added two times.
- Rounding never turns a change around: when you make prices lower, no price goes up (`src/lib/price-change.ts`).
- Each change of prices makes an alert in the Watchdog.

## Files

`src/modules/prices/service.ts`, `src/app/api/v1/prices`, `src/app/(app)/prices`.
