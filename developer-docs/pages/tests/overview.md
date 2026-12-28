# Kinds of tests

A test is a small program that checks our program. We have many, so you can change the code without fear.

```mermaid
flowchart TB
  A["<b>Unit tests</b><br/>small functions, no database<br/>some seconds"] --> B["<b>API tests</b><br/>a real test app and database<br/>some minutes"]
  B --> C["<b>Browser tests</b><br/>real clicks in Chrome, Firefox and Safari<br/>many minutes"]
  C --> D["<b>Full test copy</b><br/>the whole server setup<br/>about 10 minutes"]
```

| Kind | Folder | Command | Needs |
| --- | --- | --- | --- |
| Unit | `tests` | `npm test` | Nothing |
| API | `tests/api` | `npm run test:api` | The test app |
| Browser | `tests/e2e` | `npm run test:e2e` | The test app |
| Driver app | `mobile/driver/test` | `flutter test` | Flutter |
| Full copy | `scripts/staging` | `bash scripts/staging/run.sh` | Docker |

Every file starts with a line that says what it checks. All files: [the list](/reference/made/files-tests).

## Names of the files

- A normal name, like `tests/loyalty.test.ts`, tests one feature.
- `fixes-...` holds the tests from a **bug hunt**. Each test failed before its bug was fixed. So the bug cannot come back. The code in the name (like `R23-1`) is the round and the number of the bug.

## Good ones to read first

| File | Why |
| --- | --- |
| `tests/api/journey.test.ts` | One item from the first save to the pick up |
| `tests/api/money.test.ts` | The money rules |
| `tests/api/security.test.ts` | Who may not do what |
| `tests/api/role-scenarios.test.ts` | A day of each role |
| `tests/e2e/flows.spec.ts` | The most important clicks |

## Nothing real is sent

The test app has a pretend Twilio, Telegram and Google (`tests/api/fake-twilio.ts`). A test can ask it: which messages came? `tests/api/fake-email.ts` plays the email company.

Next: [Run the tests](/tests/run), [Write a test](/tests/write).
