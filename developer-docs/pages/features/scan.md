# Scan

| | |
| --- | --- |
| Page | `/scan` (Alt + C) |
| Rights | `scan.do`, or `trips.drive` for drivers |
| Switch | `scan` |
| API | `POST /scan` (one), `POST /scan/many` (driver app), `PUT /scan` (finish an arrival) |
| Tables | times on `Box`, and one row in `Scan` for each scan |

<Picture src="scan.webp" text="The Scan page with the answer for one box." />

## The kinds of scan

| Button | Step in the code | Who | What it does |
| --- | --- | --- | --- |
| Give to airline | `AIRPORT_OUT` | Driver, sending branch | Box is with the airline |
| Collect at airport | `AIRPORT_IN` | Driver, pickup branch | Box was collected |
| In at branch | `BRANCH_IN` | Pickup branch | Box is at the branch. **Only this makes an item ready** |
| Just check | `CHECK` | Branch | Only looks. Changes nothing |
| (driver app) | `BRANCH_OUT` | Driver | Driver took the box |
| (driver app) | `BRANCH_GIVEN` | Driver | Driver gave the box to the branch |

## Three ways to scan

1. **Phone camera:** `src/modules/scan/camera.tsx` (library zxing).
2. **USB scanner:** it types like a keyboard. The cursor is always in the box.
3. **By hand:** type `ADD-48213-1`.

## Rules

- Scans wait in a line and are sent one after the other. A fast scanner loses nothing.
- The same box two times: "You scanned this box before. Nothing changed."
- A wrong box (other branch, cancelled, returned) gives a red answer with a clear word: STOP.
- Green sound, red sound, and a shake on Android phones (`src/lib/sound.ts`).
- A scan with no answer keeps its code and has "Try again".
- After an arrival, "Finish" lists the missing boxes and tells the branch.

The code, step by step: [Scan a box](/code/scan).

## Files

`src/modules/scan/service.ts` (all rules), `src/modules/scan/parse.ts` (reads every kind of code), `src/app/(app)/scan`, `src/app/api/v1/scan/route.ts`, `src/app/api/v1/scan/many/route.ts`.
