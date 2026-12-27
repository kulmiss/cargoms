# Login and passwords

| | |
| --- | --- |
| Pages | `/login`, `/forgot` |
| API | everything under `/auth` |
| Tables | `User`, `Session`, `LoginTicket`, `PasswordResetCode` |
| Settings | Settings > Login safety |

<Picture src="login.webp" text="The login page. The picture and the logo come from Settings." />

## The normal login

Phone and password. The phone can be typed with or without the country code. Then the person has a session for 30 days, or until 30 minutes without work.

## The second step

People who see all branches, and the super admin, also type a 6-number code from an app on their phone (Google Authenticator or another one).

- First login: they scan a QR code and get 10 backup codes. Each backup code works one time.
- Lost phone: the super admin resets it on the Workers page. For the super admin: `npm run reset-2fa -- <phone>` on the server.
- The demo website does not ask for it.

## Forgot the password

The worker types the phone and gets a code by SMS. Three rules hide who has an account:

1. The answer is always the same.
2. The SMS is sent after the answer, so the time is the same too.
3. A code works for a short time, and only some tries.

Without Twilio, a manager sets a new password on the Workers page.

## Wrong passwords

5 wrong ones lock the account for 1 hour. The super admin can change both numbers. A manager with `users.unlock` can open it.

The code, step by step: [Log in](/code/login).

## Files

| File | What it does |
| --- | --- |
| `src/app/api/v1/auth/login/route.ts` | First step |
| `src/app/api/v1/auth/login/code/route.ts` | Second step |
| `src/modules/auth/two-step.ts` | Tickets, wrong tries, codes, session |
| `src/modules/auth/service.ts` | Find a worker by phone |
| `src/lib/auth.ts` | Read the session in each request |
| `src/lib/use-page-ready.ts` | The button waits until the page can work |
