# Customer website

Everybody can open it, without a login.

| | |
| --- | --- |
| Pages | `/` (Home), `/track`, `/t/<code>`, `/branches`, `/how-it-works`, `/cannot-send`, `/about`, `/contact` |
| Switches | `tracking`, `public_branches` |
| Code | `src/app/(public)` |

<Picture src="website.webp" text="The Home page for customers." />

<div class="side-by-side">
<Picture src="track.webp" text="Tracking one item" />
<Picture src="public-branches.webp" text="All branches" />
</div>

## How it is made

- The pages are made on the server. They need very little JavaScript, so they are fast on old phones.
- Everything comes from the system: name, logo, branches, forbidden items. `publicData()` in `src/app/(public)/data.ts` reads it.
- The look is yellow and black, like an airport. It is in `src/app/(public)/site.css`. The drawings (the plane from above, the trip of an item) are in `src/app/(public)/airport.tsx`. Each city is a sign with its 3 letters, so a new city needs no drawing.
- The 2 colors are the setting `website`: the main color and the accent color. `websiteColors` in `src/lib/website.ts` gives them to the pages, and picks black or white text, so the text is easy to read on every color. The staff pages keep the brand color.
- The letters of the titles are in `src/app/(public)/fonts/archivo-wide.woff2`: the Archivo font with only one width, so it is small.
- It is always light. The staff pages have light and dark.

## Tracking

`publicTrack` in `src/modules/tracking/service.ts` decides what the public may see: steps, cities, dates, and the pickup branch. **Never a name or a phone.**

### Stop people who guess codes

`src/modules/tracking/guard.ts` counts wrong codes for each internet address:

- After 5 wrong codes in 15 minutes: a small sum must be solved.
- After 5 wrong sums, or 30 wrong codes in one hour: wait.
- Look-ups of one address go one after the other. So 100 guesses at the same moment do not pass.

## Rules

- No prices on the website. The owner wants this.
- "What people say" shows only real words from Settings. Do not invent reviews.
- When a switch is off, its links and buttons are gone too.
