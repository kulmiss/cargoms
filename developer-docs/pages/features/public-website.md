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
- The colors, the texts and the top picture are the setting `website`. The super admin changes them on the [Landing page screen](#the-landing-page-screen). `websiteColors` in `src/lib/website.ts` gives them to the pages, and picks black or white text, so the text is easy to read on every color. The staff pages keep the brand color.
- On Home, white and gray parts take turns. `middle` in `src/app/(public)/welcome/home.tsx` gives each part its color, so it is also right when a part is hidden, moved or added.
- The questions are plain `<details>` boxes: they open without JavaScript.
- The letters of the titles are in `src/app/(public)/fonts/archivo-wide.woff2`: the Archivo font with only one width, so it is small.
- It is always light. The staff pages have light and dark.

## The Landing page screen

The super admin opens **Landing page** in the menu (`/website`). Nobody else can see it or use it.

<Picture src="landing-page.webp" text="The boxes on one side, the preview on the other side." />

| | |
| --- | --- |
| Screen | `src/modules/website/ui` |
| API | `GET` and `PUT /api/v1/website` (the draft), `POST /api/v1/website/publish`, `POST /api/v1/website/back` |
| Checks | `src/modules/website/rules.ts` |
| Table | `Setting`: key `website` = what customers see, key `_websiteDraft` = the draft |

- Each change is saved by itself in the **draft**: a copy that customers do not see. **Publish** makes the draft the real website, and writes a line in the Activity Log.
- The preview is the real Home page with the draft: `/website-preview`. Only the super admin can open it.
- The top is always the first part. The others can be hidden and moved, and the super admin can add up to 6 own parts. `partOrder` in `src/lib/website.ts` gives the order. A new part that comes with an update gets its normal place.
- **Go back** (`POST /api/v1/website/back`): to the last published version (key `_websiteBefore`, customers see it at once), to what customers see now, or to the first design (as a draft).
- Every text has its first words in `PARTS` in `src/lib/website.ts`. Only changed texts are saved. An empty box brings the first words back. The same steps, reasons and questions also show on the other pages.
- To make a new text changeable: add it to `PARTS`, then use `t("part.field")` in the page. The box on the screen comes by itself.
- `colorWarnings` warns about colors that are hard to read. It does not stop anybody.

## Tracking

`publicTrack` in `src/modules/tracking/service.ts` decides what the public may see: steps, cities, dates, and the pickup branch. **Never a name or a phone.**

### Stop people who guess codes

`src/modules/tracking/guard.ts` counts wrong codes for each internet address:

- After 5 wrong codes in 15 minutes: a small sum must be solved.
- After 5 wrong sums, or 30 wrong codes in one hour: wait.
- Look-ups of one address go one after the other. So 100 guesses at the same moment do not pass.

## Rules

- No prices on the website. The owner wants this.
- No link to the staff login on the website. The owner wants this. Staff open `/login`.
- "What people say" shows only real words, typed on the Landing page screen. Do not invent reviews.
- When a switch is off, its links and buttons are gone too.
