# Money, dates and phones

Small helpers that stop big mistakes. Always use them.

## Money

`src/lib/money.ts`

- **Never add two money types.** Each country's money is shown alone. There are no exchange rates.
- `toNum(x)`: money from the database or from JSON is not a number. This makes it one.
- `round2(x)`: two decimals. Use it after each step of math.
- `formatMoney(x, "ETB")`: for people.
- `typedNumber(text)`: reads what a person typed. "1,000" is a thousand. "12,5" is 12.5. When it is not clear, it gives `NaN`, and then you show `BAD_NUMBER`. **Never save 0 in place of a number that is not clear.**

```code-of
src/lib/money.ts # typedNumber, round2, formatMoney
```

Other files for money: `src/lib/tax.ts` (VAT), `src/lib/loyalty.ts` (rewards), `src/lib/price-change.ts` (change many prices by a percent), `src/lib/limits.ts` (the biggest numbers).

## Dates

`src/lib/dates.ts`

Three things make dates hard here:

1. **Each country has its own time zone.** "Today" in a branch is the day in its country, not the day of the server.
2. **The owner can pick the Ethiopian calendar.** Its year has 13 months, and its year number is 7 or 8 lower.
3. **A money day is a text**, like `2026-12-27`. We call it `dayKey`.

| You need | Use |
| --- | --- |
| The day in a branch | `dayKey(new Date(), timeZone)` |
| When the day started there | `startOfLocalDay(timeZone)` |
| Show a date on a screen | `date(x)` or `when(x)` from `useApp()` |
| Show a date on the server | `formatDate(x, { timeZone, calendar })` |
| A date box | `DateBox` |
| "3 min ago" | `ago(x)` from `src/lib/ago.ts` |

`when()` says "Today, 09:56". Use it only for lists on a screen. On paper, in files and in the history always show the full date, because "today" is wrong tomorrow.

::: danger Do not do this
`new Date().toISOString().slice(0, 10)` gives the day in London. In Addis Ababa that is wrong for three hours each night.
:::

## Phones

`src/lib/phone.ts`

We keep every phone in full form: `+251911223344`. Workers type `0911223344`, `911223344` or `00251911223344`. All of these work.

- `normalizePhone(text, rule)`: full form, or `null` when it is wrong. The rule comes from the table `Country`: the code, the length, and in some countries a biggest length (`phoneLengthMax`).
- **The first 0 is taken away**, but not in a few countries where it is a real part of the number, like Ivory Coast and Italy (`KEEPS_ZERO`).
- `phoneSize(rule)`: the length in words, "9" or "10 to 11".
- `searchDigits(text)`: the numbers to search for, without `0` or `+251`.
- `maskPhone(phone)`: hides the middle, for places where not everybody may see it.

## Codes

A code can be typed in many ways: `ADD-48213`, `add48213`, `add 48213 2`, or the whole tracking link from a QR code. `parseScan` in `src/modules/scan/parse.ts` reads them all. For a search box use `codeSearch` from the same file.

## Other small helpers

| File | What it does |
| --- | --- |
| `src/lib/plural.ts` | "1 box", "3 boxes" |
| `src/lib/rules.ts` | Finds forbidden words in a text |
| `src/lib/company.ts` | The company name. Never write it by hand |
| `src/lib/device.ts` | "Chrome on Android" |
| `src/lib/sound.ts` | Beep and shake after a scan |
| `src/lib/message-note.ts` | Turns an error of Twilio into easy words |
| `src/lib/print-size.ts` | Remembers the paper size of this computer |
| `src/lib/activity-values.ts` | Shows old and new values in the Activity Log |
| `src/lib/staff-metadata.ts` | Title and icon of the staff pages |
