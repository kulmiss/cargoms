# Screens

## How a page is made

A staff page is one file: `src/app/(app)/<name>/page.tsx`. Around it is the layout `src/app/(app)/layout.tsx`. The layout runs on the server. It checks the login, and reads the switches and the settings. Then `AppShell` (`src/components/shell.tsx`) draws the top bar and the menu.

Most pages start with `"use client"` and load their data from the API. This is a small page, the list of Money out:

```code-of
src/app/(app)/money-out/page.tsx from "export default function MoneyOutPage" to "Add money out"
```

<Picture src="money-out.webp" text="The page Money out: a header, number cards, and a table." />

## What every page can use: `useApp()`

`src/components/app-context.tsx` gives each screen the same small box of tools:

```code-of
src/components/app-context.tsx # AppData, useApp
```

- `user`: who is logged in
- `can("...")`: has this right?
- `on("...")`: is this feature on?
- `date(...)`, `when(...)`: a date in the right time zone and calendar

## The parts

Import all of them from `@/components/ui`. The file `src/components/ui.tsx` only collects them.

| Part | What it is |
| --- | --- |
| `Button`, `LinkButton` | A button. A link that looks like a button |
| `Input`, `Select`, `Textarea`, `Checkbox`, `Toggle` | Form boxes |
| `Field` | The label, the hint and the error around a box |
| `Modal`, `SidePanel`, `Confirm` | A window, a panel from the side, a yes or no question |
| `PageHeader` | Title, short text, buttons |
| `Alert`, `Badge`, `Stat`, `Empty` | Colored text, small label, number card, "nothing here" |
| `Skeleton`, `OldRows`, `LoadProblem` | While loading, old rows, "try again" |
| `Tabs`, `SearchBox`, `SideScroll` | Tabs, search box, wide things |
| `useToast` | The small message after a save |

Bigger parts for everybody are in `src/components`:

| File | What it does |
| --- | --- |
| `src/components/data-table.tsx` | The table of every list |
| `src/components/add-first.tsx` | "There is no price yet. Add one first", with a link |
| `src/components/date-box.tsx` | A date box that also shows the Ethiopian day |
| `src/components/contact-buttons.tsx` | Call and WhatsApp buttons |
| `src/components/branch-map.tsx` | The map (Leaflet) |
| `src/components/charts.tsx` | Simple bar charts |
| `src/components/loyalty-badge.tsx` | The star with the number of shipments |
| `src/components/bottom-bar.tsx`, `src/components/phone-menu.tsx` | The bar and the menu on phones |
| `src/components/install-app.ts` | "Put the app on this phone" |
| `src/components/layers.tsx` | Windows on top of windows: Esc, Back, cursor |
| `src/components/leave-guard.tsx` | "You did not save. Leave?" |
| `src/components/login-again.tsx` | Log in again without losing the form, auto logout |
| `src/components/load-problem.tsx` | What to show when the server does not answer |

## Lists

`DataTable` is the table of every list: search, sort, filter, hide columns, pages. There are two ways:

1. **Short lists** (some hundred rows): give all `rows`. Search and pages work in the browser.
2. **Long lists** (shipments, customers): use `useServerTable` from `src/lib/use-server-table.ts`. The server sends one page. In the route, `pageArgs` from `src/lib/paging.ts` reads the page and the sort.

On a phone, a table becomes cards or short rows. Give `short` to say what the two lines of a row show.

The helpers for tables are in `src/lib/table.ts`.

## The address remembers

The search text, the filter, the tab and the page number are in the web address. So Back works, and a link opens the same view. Use `useAddress` in place of `useState` for these:

```tsx
const [days, setDays] = useAddress("days", "30", ["1", "7", "30"]);
```

It is in `src/lib/address.ts`. Alerts use this too: `/requests?answer=<id>` opens the answer window at once (`src/lib/use-answer-link.ts`).

## Loading data

- `useSWR(path, fetcher)`: normal.
- `useList(path)` from `src/lib/use-list.ts`: for lists with filters. The old rows stay, pale, until the new ones come.
- When the server does not answer, all lists say so by themselves and show "Try again".

## Colors, light and dark

Colors are in `src/app/globals.css`. The brand color comes from Settings, so use the class for the brand and not a fixed blue. Test every new screen in **light and dark**, and on a **phone**.

<div class="side-by-side">
<Picture src="phone-home.webp" text="Home on a phone" phone />
<Picture src="phone-shipments.webp" text="A list on a phone: two lines for each row" phone />
</div>

## More rules

The rules for the look, for phones and for the keyboard are on [Rules for screens](/rules/screens). For forms read [Forms](/how/forms).
