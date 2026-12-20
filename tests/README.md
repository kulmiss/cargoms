# Tests

There are 3 kinds of tests. Each file starts with a line that says what it checks.

| Folder | What it tests | How to run |
| --- | --- | --- |
| `tests/*.test.ts` | Small parts of the code, with no app and no database (unit tests). | `npm test` |
| `tests/api/` | The real running test app, through its API (the addresses the screens call). | `npm run test:api` |
| `tests/e2e/` | The real screens, clicked in Chrome, Firefox and Safari's engine (end to end). | `npm run test:e2e` |

The API and screen tests need the test app first: `npm run build`, then `scripts/test-server.sh`.
It uses a separate test database and a fake Twilio, so no real messages are sent.

## File names

- A normal name (like `loyalty.test.ts`) tests one feature.
- A name that starts with `fixes-` keeps the tests from a bug hunt. Each test failed before its bug was fixed,
  so it stops that bug from coming back. The code in the test name (like `R23-1`) is the bug-hunt round and bug number.
- `helpers.ts`, `db.ts` and `fake-twilio.ts` are shared helpers, not tests.
