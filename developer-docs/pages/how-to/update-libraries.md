# Update the libraries

A library is code from other people that we use. The list is in `package.json`.

## When

- **At once:** GitHub says "Libraries with a known serious hole" (the check "safety" is red).
- **Every one or two months:** small updates.
- **Big versions** (like Next.js 16 to 17): one at a time, with a good reason, in its own pull request.

## Small updates

```sh
git checkout -b update-libraries
npm outdated
npm update
npm audit --omit=dev
npm run lint && npm test && npm run build
```

Then run the API tests and the browser tests: [Run the tests](/tests/run). Commit `package.json` **and** `package-lock.json`.

## Big updates

1. Read the "breaking changes" page of the library.
2. Update only this one library.
3. Run everything, also the full test copy: [Full test copy](/server/staging).

## Take care with these

| Library | Why |
| --- | --- |
| `next`, `react` | Next.js 16 is not the same as older guides on the internet. The right guides are in `node_modules/next/dist/docs/` |
| `prisma`, `@prisma/client` | Both must have the same version |
| `@node-rs/bcrypt` | It checks passwords. After an update, log in with an old account |
| `pdfkit`, `exceljs` | Make one PDF with Amharic letters and one Excel file, and look at them |
| `@zxing/browser` | Scan a real sticker with a real phone |
| `sharp` | Upload a photo and a logo |
| `@playwright/test` | After it, run `npx playwright install` |

`tests/api/libraries.test.ts` checks the known holes and the Excel file by itself.

## Not in package.json

| What | Where the version is |
| --- | --- |
| Node | `.nvmrc`, `Dockerfile`, `package.json` (`engines`), and the files in `.github/workflows` |
| PostgreSQL | `docker-compose.yml`. **A new big version needs a backup and a restore.** It cannot read the old files |
| Flutter | `mobile/driver/README.md` and `.github/workflows/driver-app.yml` |
| Libraries of the driver app | `mobile/driver/pubspec.yaml` |
| These docs | `developer-docs/package.json` |

## A new library

Do we really need it? Each one is more code that can break. Look at the license too: **no AGPL code**, because then we would have to give our code away.
