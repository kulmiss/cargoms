# Add a report

All reports are in one file: `src/modules/reports/service.ts`. The page, the Excel file and the PDF file all use the same answer. So you write a report one time.

**1. Put it in the list** `REPORT_TYPES`:

```ts
{ key: "found", label: "Lost and found", note: "Things people forgot, for each branch.", feature: "found" },
```

**2. Build it** in `buildReport`, next to the others. This is a real one, the report "Workers":

```code-of
src/modules/reports/service.ts from "if (meta.key === "workers")" to "rows: out,"
```

- `r` has the days and the branch the person picked. The rights are checked there already: a branch person gets only the own branch.
- `columns` says what to show. `type: "money"` and `type: "number"` put it on the right side, and make real numbers in Excel.
- `withTotals(rows, ["taken"], "currency")` adds a total line for **each money type**. Never add birr to dollars.
- A report that shows how things are **now** (not in a time) needs `noDates`.

**3. Compare the numbers.** Pick one branch and one day. Count by hand, or compare with the money check. Two pages with different numbers cost more trust than no report.

**4. Test it** in `tests/api`: make an item, get the report, look for the change.

## Be careful with

- **Cancelled and returned items.** Decide if they count, and say it in `note`.
- **Trips back.** A free trip back is not a new sale.
- **Money given back.** It is a payment with a minus.
- **The day** is the day of the branch.
- **Long time.** Use `groupBy` or `count` in the database. Do not load 100,000 rows to count them.

More: [Reports](/features/reports).
