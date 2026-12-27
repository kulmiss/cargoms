# Log in

Files: `src/app/api/v1/auth/login/route.ts`, `src/modules/auth/two-step.ts`, `src/lib/login-guard.ts`, `src/lib/auth.ts`.

```mermaid
flowchart TB
  A["Phone + password"] --> B{"Is this place<br/>guessing?"}
  B -->|yes| X["Wait 15 minutes"]
  B -->|no| C{"Phone known<br/>and active?"}
  C -->|no| Y["Wrong phone or password"]
  C -->|yes| D{"Locked?"}
  D -->|yes| Z["Try again in ... minutes"]
  D -->|no| E{"Password right?"}
  E -->|no| F["Count it. 5 = lock"]
  E -->|yes| G{"Strong account?"}
  G -->|no| H["Logged in"]
  G -->|yes| I["Ticket for 5 minutes"]
  I --> J["6-number code"]
  J --> H
```

## The first step

```code-of
src/app/api/v1/auth/login/route.ts from "export const POST" to "return { ok: true, token };"
```

**Why check a password when the phone does not exist?** To check a password takes some time. Without it, the answer for an unknown phone would be faster, and a stranger could find out who has an account. So we check against a made-up hash.

**Why `knownPlace`?** A whole branch has one internet address. If somebody there guesses, the workers of the branch must still get in.

## Count wrong tries

```code-of
src/modules/auth/two-step.ts # countWrong
```

The count and the lock are **one** SQL command. If we first read the count and then write it, 100 guesses at the same moment would all see "0 wrong tries".

`finishLogin` looks at the lock one more time, in the same step with the save. Maybe the right password was one of these 100 guesses.

## The ticket

After the right password, a strong account gets a **ticket**, not a login. It works 5 minutes and only for the code step. A new password deletes it.

## The code from the phone

`src/lib/totp.ts` works out the 6 numbers from a secret and the time. We take the code of now, and 30 seconds before and after. A code works only one time (`totpLastStep`).

## The session

```code-of
src/lib/auth.ts # createSession, getUserByToken
```

- The browser gets a random token in a cookie that JavaScript cannot read (`httpOnly`).
- The database keeps only the **hash** of the token.
- Each request finds the person by this hash. The answer is kept 4 seconds.
- Auto logout: too long without work, and the session is deleted. A session of the driver app has no auto logout, because the app asks for its PIN.
- `x-background`: a check from a hidden tab is not work.
