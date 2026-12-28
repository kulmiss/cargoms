# Emails for the team

Reports and alerts by email. Customers get no emails.

| | |
| --- | --- |
| Settings | Settings > Email (only the super admin). The accountant: Settings > Rules |
| Each person | The menu with your name > My emails, or the form of a worker |
| Code | `src/modules/email` |
| API | `/settings/email`, `/settings/email/test`, `/settings/email/log`, `/me/emails` |
| Tables | `EmailLog`, `EmailFile`, `KnownDevice`, `User.email`, `User.emailOff` |

## The way of an email

```mermaid
flowchart LR
  A["Something happens,<br/>or a report is due"] --> B["peopleFor(kind)<br/>who gets it?"]
  B --> C["queueEmail()<br/>a row in EmailLog"]
  C --> D["sendDue()<br/>at once, and every minute"]
  D -->|taken| E["SENT"]
  D -->|"no internet"| C
  D -->|"wrong address"| F["FAILED<br/>and an alert in the bell"]
```

## Who gets what

The list is in one place:

```code-of
src/modules/email/kinds.ts # EMAIL_KINDS
```

To add an email: add it to this list, then call `tellPeople(await peopleFor("your_kind"), {...})`. It then shows by itself in "My emails".

## Rules

- **An email never stops the work of a person.** Alerts run next to the request. An error is only written in the log of the server.
- **The `key` stops doubles.** Two runs of a job at the same moment make one email.
- **A report is made as the person who gets it.** So a branch manager only gets the own branch, and files only with the right `reports.export`.
- **System and backup problems go only to the super admin.** They come from one place: `src/modules/outside-alerts/check.ts`.
- **When the database is down,** the list cannot be used. Then `emailProblem` sends straight away, with the last account and addresses it knows.
- **A wrong password** pauses all sending for 15 minutes. A new password, or a good test, starts it again.
- **During an update** nothing is sent.
- Names and notes from people go through `esc()`. Nothing they type can become a part of the page.
- **Keep it small.** An email is made from the parts in `look.ts` (`hero`, `stats`, `todo`, `bars`, `lines`, `facts`...). A list shows 12 lines at most (`linesPart`). Long tables go in the Excel and PDF files. Gmail cuts an email at 102 KB.
- **No pictures from the internet.** The logo goes inside the email: `smtp.ts` adds it when the page has `cid:company-logo`.
- No button in the email when `APP_URL` is `localhost`: the link would not open on a phone.

## When a report is due

`dueReports` in `src/modules/email/reports.ts` gets the time and gives the reports. It has no database, so it is easy to test. The computer can be off at 7:00, so a report also comes later: weekly until Wednesday, monthly until day 5.

## New login

An owner or super admin logs in from a browser that is new for this person: an email goes out. A browser is known by its own cookie (`cms_device`), not by its name.

## Tests

`tests/api/fake-email.ts` plays the email company. The test app sends there because of `SMTP_TEST_ADDRESS`. Never set this value in real use.

The guide for the owner is `docs/EMAIL.md`.
