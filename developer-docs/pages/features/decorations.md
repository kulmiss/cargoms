# Holiday decorations

A small drawing and a greeting for a holiday, like Ramadan or New Year. One event at a time.

| | |
| --- | --- |
| Where | Settings > Decorations |
| Right | Only the super admin |
| On or off | Off at the start. The super admin turns it on. It can turn off by itself after a last day |
| Table | `Setting`, key `decoration` |

<Picture src="settings-decorations.webp" text="The settings: the switch, the 6 events and the last day." />

## Where it shows

| Place | What | File |
| --- | --- | --- |
| Staff pages | A drawing in the top bar, a greeting on Home | `src/app/(app)/layout.tsx` |
| Login page | A big drawing on the side. On a phone, only the greeting | `src/app/(auth)/layout.tsx` |
| Customer website | A small drawing by the logo | `src/app/(public)/layout.tsx` |
| Home of the customer website | Drawings beside the big words, and a greeting | `src/app/(public)/welcome/page.tsx` |

Receipts, stickers and the driver app never change.

## Which event shows now

```code-of
src/lib/decorations.ts # decorationNow
```

- `until` is the last day, like `2027-01-03`. On that day it still shows. It ends at midnight in Addis Ababa.
- No job turns it off. Each page looks at the day when it loads. A page that is already open changes at the next load.

## Why it is light

- The drawings are SVG code in `src/components/decoration.tsx`. No picture files, and nothing moves.
- The server makes the drawing and sends only the one that is on. When it is off, no drawing is sent.
- Clicks go through it, and screen readers skip the drawing.
- In the top bar it shows only when there is room. A narrow bar gets one small part, or nothing.

## Add an event

1. Add it to `DECORATIONS` in `src/lib/decorations.ts`: a key, a name and a greeting.
2. Type check (`npm run lint`). It shows the two lists in `src/components/decoration.tsx` that need a drawing: `BAR` (the top bar) and `PARTS` (the other places).
3. Use the colors at the top of that file. `src/app/(public)/site.css` changes them for the yellow website.

Tests: `tests/decorations.test.ts`, `tests/api/decorations.test.ts` and `tests/e2e/decorations.spec.ts`.
