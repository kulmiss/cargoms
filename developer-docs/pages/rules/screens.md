# Rules for screens

The people who use CargoMS are busy, and some are new to computers. Many use a small phone.

## Every screen

- Works from **360 px** to a very wide screen, also with a phone on its side.
- Works in the light **and** the dark theme.
- Works with only the keyboard. A person who cannot see can use it with a screen reader.
- Says when it loads, when it is empty, and when it cannot load.
- Shows nothing that the person may not do. Ask `can("...")`, `on("...")`, and `useCanOpen` before a link.

## Lists

- Use `DataTable`. It has search, sort, pages and cards.
- On a phone, a row is **two short lines** (`short`). Tap it to see more.
- When a tap opens nothing, everything a person needs must be in the row. Long reasons are never cut.
- Long text gets `wide: true`.
- Search, filters and the open tab go in the address (`useAddress`), so Back brings the same list.

## Buttons

- One main button in each place. Blue = main. Red = cannot be undone.
- The name says what happens: "Save shipment", not "OK".
- A link that looks like a button is `LinkButton`. **Never a `Button` inside a link.**
- A small word that can be tapped gets `SMALL_LINK`, so a finger can hit it.
- Enter presses the main button of a window. Never a red one.

## Windows

- Every form window has "Cancel".
- Typed text is never lost without a question.
- Esc and the Back button of the phone close only the top window.

## Phones

- Long help text under the title is hidden (`subOnPhone` keeps it, when it is about this very thing).
- Messages after a save show at the **top**. At the bottom they cover the Save button.
- A big box or menu is never higher than the screen. Use the class `short:` for low screens.

## Colors

The colors of the steps are in one file, `src/lib/status.ts`. Do not pick your own.

| Step | Color |
| --- | --- |
| Saved | Gray |
| In batch | Yellow |
| At airport | Blue |
| Arrived | Light blue |
| Ready | Green |
| Picked up | Purple |
| Returned | Pink |
| Late, not picked up, cancelled | Red |

Never use **only** a color. A person who does not see colors needs the word too.

The main color is from Settings. Use `bg-brand` and `text-brand`, not a fixed blue.

## Dates

- `when()` can say "Today" and "Yesterday". Only for lists on the screen.
- Prints, files and the history of an item always show the full date.
- A date box is `DateBox`. It shows the Ethiopian day under it.

## Before you finish

Look at your screen at 360, 768 and 1440 px, light and dark. More: [Screens](/how/screens).
