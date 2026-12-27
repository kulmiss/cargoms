# Run the tests

## The fast ones (do this always)

```sh
npm run lint            # types
npm run format:check    # layout. Fix it with: npm run format
npm run check:any       # no "any"
npm run check:routes    # every address has a right
npm test                # unit tests
```

One file only:

```sh
npx vitest run tests/loyalty.test.ts
```

## The test app

The API and browser tests need a running **test app**. It has its own database `cargoms_test` and its own port, 3100. Your normal database is not touched.

```sh
npm run build
scripts/test-server.sh
```

Leave this window open. Use a second window for the tests.

- The script **empties** the test database at each start and fills it with demo data.
- The name of the database must have `test` in it. Else the script stops. This saves you from a bad mistake.
- After a change in the code: `npm run build` again, and start the script again.
- On Windows use WSL or Git Bash.

Your database has another password? `TEST_DATABASE_URL=postgresql://... scripts/test-server.sh`

## API tests

```sh
npm run test:api
npx vitest run --config vitest.api.config.mts tests/api/money.test.ts
```

One name only: add `-t "part of the name"`.

They run one file at a time, because they share one database.

## Browser tests

The first time: `npx playwright install chromium`.

```sh
npm run test:e2e
npx playwright test tests/e2e/flows.spec.ts --project=desktop
npx playwright test --headed          # see the browser
npx playwright test --ui              # step by step, very good to find a problem
```

| Project | What it is |
| --- | --- |
| `desktop` | A computer. All tests |
| `phone`, `small-phone`, `tablet` | Only tests with `@phone` in the name |
| `firefox`, `safari`, `iphone` | Only with `PW_ALL_BROWSERS=1`. GitHub always runs them |

## A test is red

1. Read the text of the error first.
2. Run only this test again.
3. Browser test: open the picture and the trace in the folder `test-results`: `npx playwright show-trace <file>`.
4. Red only sometimes? That is a real problem too: two things run in another order. Find it. Do not only run it again.

::: danger Never turn a test off to make it green
If the rule changed, change the test, and say why in the pull request.
:::

**"Log in" tests are slow or fail?** Owner and super admin need a 6-digit code that changes every 30 seconds. The clock of your computer must be right.
