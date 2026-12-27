# Printing

| | |
| --- | --- |
| Pages | `/print/<id>` (receipt and stickers), `/print/batch/<id>` (list of a batch) |
| Switch | `printing` |

<Picture src="receipt.webp" text="Receipt and stickers on A4." />

## What is printed

- **Receipt:** company, code, branches, people, boxes, price, discounts, TIN and VAT, paid or not. Each box shows as "Item 1 - Clothes, Shoes". The text "More details" is never on it.
- **Stickers:** one for each box, with a QR code, the code, the city and the number of the box ("2 of 3").
- **Batch list:** all items of a flight.

## How it works

- The page `src/app/print/[id]/page.tsx` is made on the server and has no menu.
- `PrintAll` (`src/modules/shipments/print-all.tsx`) opens it in a hidden frame and prints with one press.
- Two papers: label printer (100 × 150 mm) and A4. Each computer remembers the last choice in a cookie (`src/lib/print-size.ts`).
- QR codes are SVG (`src/lib/qr.ts`), so they are sharp and fast.

## What is in the QR code

The tracking link with the code and the number of the box. So a customer can scan it with a phone, and our scanner can read it too. When "Tracking" is off, only the code is in it. `parseScan` reads both.

## Rules

- Dates on paper are always full dates in the calendar of the company. Never "Today".
- "Save and print" is only on computers. On phones the browser blocks a window that opens after a wait.
- An item with nothing to pay says "Nothing to pay", not "Not paid".
