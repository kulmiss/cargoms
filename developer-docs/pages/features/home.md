# Home page

| | |
| --- | --- |
| Page | `/` |
| Switch | `dashboard` |
| API | `GET /dashboard` |

Each person sees another Home. A manager sees the branch. The owner sees all branches, a map and charts. A driver goes to My trips.

<Picture src="home-manager.webp" text="Home of a branch manager." />

## The parts

| Part | What it shows | Code |
| --- | --- | --- |
| **To do now** | Jobs that wait for this person: make a batch, scan in, call receivers, count the money | `src/modules/dashboard/todo.ts` |
| Number cards | Saved today, waiting, coming, ready, late | `src/modules/dashboard/home-view.tsx` |
| Money cards | Income of today, for each money type | the same file |
| Map | Branches, and items on the way (people who see all branches) | `src/components/branch-map.tsx` |
| Charts | Items and money for each day | `src/components/charts.tsx` |
| First steps | For a new company: what to add before the first shipment | `src/modules/dashboard/first-steps.tsx` |

## Rules

- "To do now" shows only jobs that this person **may** do. Each line has a button that opens the right page.
- The branch money shows only to people who check money or see reports. Others see only what they took themselves.
- One call to `/dashboard` brings all numbers.
- People who are not logged in and open `/` see the customer website. `src/proxy.ts` does this.
