# Checks on GitHub

When you open a pull request, GitHub runs all checks by itself. **Merge only when all are green.**

| Check | File | What it does |
| --- | --- | --- |
| **check** | `.github/workflows/check.yml` | Types, layout, no `any`, unit tests, build |
| **safety** | `.github/workflows/check.yml` | Known holes in libraries, every API address has a right, no keys in the code |
| **app-tests** (3 parts) | `.github/workflows/check.yml` | API tests, and browser tests in Chrome, Firefox and Safari |
| **staging** | `.github/workflows/full-test.yml` | The [full test copy](/server/staging) |
| **driver-app** | `.github/workflows/driver-app.yml` | Checks and tests of the driver app, also with the real server |
| **docs** | `.github/workflows/docs.yml` | These docs still fit the code |

They need about 10 to 30 minutes. A new push stops the old run.

## Red. What now?

Click "Details" next to the red check. Go to the first red line, not to the last one.

| Red in | Most often | Do this |
| --- | --- | --- |
| `format:check` | Layout | `npm run format`, commit |
| `lint` | Types do not fit | `npm run lint` on your computer |
| `check:any` | A new `any` | Use a real type |
| `check:routes` | A new address without a right | [Add an API address](/how-to/add-an-api-address) |
| `npm audit` | **Not your change.** A hole was found in a library | [Update the libraries](/how-to/update-libraries) in its own pull request |
| `gitleaks` | Something looks like a password | Is it real? **Change that password now**, it is on the internet. Is it made-up? Put it in `tests` |
| Browser tests | A click does not work | Download "test-output" at the bottom of the run. It has pictures and the app log |
| `docs` | A file moved, or a page has a broken link | The text says which page and line |

## Yellow notes from "docs"

Yellow does not stop you. It says: something new in the code has no words in the docs yet. Please write some.

## Merge

- Use **"Create a merge commit"**.
- Nothing goes to the server by itself. Somebody runs `bash update.sh`: [Update the server](/server/update).
