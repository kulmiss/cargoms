# Close a money day

Files: `src/modules/money-check/service.ts` and `src/app/api/v1/money-check/confirm/route.ts`. What the page does: [Daily money check](/features/money-check).

## 1. What should be there?

```code-of
src/modules/money-check/service.ts # buildDay
```

- All payments of this branch and this `dayKey`.
- One line for each worker + payment type + money type.
- Minus rows make a line smaller, or even less than zero.
- After the confirm, the lines come from the saved check and not from the payments. **A confirmed day never changes.**
- A payment that is not in the list of confirmed payments is "late". We compare **ids**, not times. Two things can happen in the same moment, and then a time is not enough.

## 2. One change at a time

```code-of
src/modules/money-check/service.ts # changeDay
```

First make the row if it does not exist. Then lock it. Then do the work. So two managers cannot write over each other.

## 3. Confirm

```code-of
src/app/api/v1/money-check/confirm/route.ts from "const { confirmed, t, diffs } = await changeDay" to "then confirm again.\");"
```

Before the day is locked, four things are checked:

1. It is not confirmed already.
2. Every line has a counted number.
3. `sameExpected`: no payment came while the manager was counting.
4. `sameCounted`: no other manager typed other numbers.

## 4. Differences

```code-of
src/modules/money-check/service.ts # differences
```

Why do we look at each worker? One has 100 too much and another has 100 too little. The total is right, but something is wrong.

When there is a difference, the owner gets a red alert. The day is locked anyway. The difference stays visible for ever.
