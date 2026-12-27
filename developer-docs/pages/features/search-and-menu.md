# Search, menu and shortcuts

## Quick search (Ctrl K)

<Picture src="search.webp" text="Search finds items, customers, workers and pages." />

`GET /search` answers while the person types. It finds items by code, name or phone, customers, workers, and also pages of the menu. Each person finds only what they may see. A full code looks only at codes, so it is very fast. The code is `src/app/api/v1/search/route.ts`.

## The menu

`src/components/nav.ts` has all pages in groups. Each line can have a right and a feature. A page without them shows for everybody.

```code-of
src/components/nav.ts # NavItem
src/components/nav.ts from "href: \"/batches\"" to "feature: \"batches\""
```

The menu can be small (only icons). The choice is saved for the person in `User.prefs`.

On phones there is a bar at the bottom with Home, the first 3 pages this person may open, and Menu.

## Shortcuts

Hold Alt and press a letter. The switch is `shortcuts`.

| Keys | Page |
| --- | --- |
| Alt + N | New shipment |
| Alt + S | Shipments |
| Alt + P | Pick up |
| Alt + C | Scan |
| Alt + H | Home |
| Alt + B | Flight batches |
| Alt + I | Coming to my branch |
| Ctrl + K | Search |

They are in `src/components/shell.tsx`. They use `leaveTo()`, so a half-filled form asks first.
