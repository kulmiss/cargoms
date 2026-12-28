# Reports

| | |
| --- | --- |
| Page | `/reports` |
| Rights | `reports.view`, `reports.export` |
| Switches | `reports`, `smart_reports` |
| API | `GET /reports`, `GET /reports/:type`, `GET /reports/smart` |

<Picture src="reports.webp" text="A report with its totals." />

## All reports

```code-of
src/modules/reports/service.ts # REPORT_TYPES
```

And the **smart report**: the busiest routes, the slowest branches, the best days (`smartReport`).

## How it works

Every report gives the same shape: columns, rows, and rows with totals. So one screen, one Excel writer and one PDF writer are enough for all reports.

```mermaid
flowchart LR
  A["buildReport()"] --> B["Report<br/>columns + rows + totals"]
  B --> C["Screen"]
  B --> D["Excel<br/>exceljs"]
  B --> E["PDF<br/>pdfkit"]
```

`?format=xlsx` or `pdf` in the address gives the file. This needs `reports.export`.

## Rules

- **Money types are never added together.** Each one has its own total.
- Days are local days of the person.
- A branch worker sees only the own branch.
- A report of a feature that is off is not in the list.
- A trip back is not a new item.
- VAT is not income in the Profit report.
- A returned or cancelled item, or an item with a refund, counts only the money that was kept. The Profit and VAT reports use the same SQL for this (`KEPT_PART`).
- Excel has real dates and numbers. With the Ethiopian calendar the dates are text, because Excel does not know this calendar.
- PDF has fonts for Amharic and Arabic letters. Other alphabets show "?".
- Big files rest between rows (`breathe`), so other people do not wait.

To add one: [Add a report](/how-to/add-a-report).

## Files

`src/modules/reports/service.ts` (numbers), `src/modules/reports/export.ts` (files), `src/app/(app)/reports`.
