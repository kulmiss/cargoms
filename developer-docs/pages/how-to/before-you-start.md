# Before you start a change

Every change goes the same way, small or big.

```mermaid
flowchart LR
  A[Read DECISIONS.md] --> B[New branch]
  B --> C[Change the code]
  C --> D[Checks on your computer]
  D --> E[Pull request]
  E --> F[Checks on GitHub]
  F --> G[Merge]
  G --> H[Update the server]
```

## 1. Look if it was decided before

Open `docs/DECISIONS.md` and search for the topic. The owner answered many questions there. If your idea is against a decision, ask the owner first. Do not change it quietly.

## 2. Make a branch

```sh
git checkout main
git pull
git checkout -b short-name-of-the-change
```

Never work on `main`. The server gets its code from there.

## 3. Find the right place

| You want to change | Start here |
| --- | --- |
| Something on a page | `src/app/(app)`, the folder with the name in the address |
| A rule | `src/modules`, the file `service.ts` of the feature |
| What the server sends | `src/app/api/v1` |
| Something that everybody uses | `src/lib`, `src/components` |

The page of the feature in these docs has a list "Files" at the end.

## 4. Ask these questions

Most bugs we had came from one of these. Go through the list for each change.

- **Who may do it?** Is there a right (`perm`) in the route? Does a branch worker see only the own branch?
- **Can it be turned off?** Is `feature` in the route and `on("...")` on the screen?
- **Two clicks?** Does it save two times?
- **Two people at the same moment?** Is the row locked, and checked again inside the lock?
- **Money?** Are you using `round2` and `toNum`? Is the money type right for the country?
- **Date?** Is it the day of the **branch**, not of the server?
- **Phone?** Does it work on a screen of 360 px?
- **Words?** Easy English? Not the word "owner" on a screen for workers?
- **Log?** Does the Activity Log show who did it?
- **Help?** Does the Help page still say the truth?

## 5. Check on your computer

```sh
npm run format
npm run lint
npm run check:any
npm run check:routes
npm test
```

All five are fast. For the big tests see [Run the tests](/tests/run).

## 6. Open a pull request

Write in easy words what changes for the people who use it. GitHub runs all checks by itself. When all are green, it can be merged. Use **"Create a merge commit"**.

If you decided something new with the owner, add one line to `docs/DECISIONS.md` in the same pull request. If a page of these docs is not true any more, change it too.
