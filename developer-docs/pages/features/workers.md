# Workers

| | |
| --- | --- |
| Pages | `/workers`, `/workers/online` |
| Rights | `users.view`, `users.manage`, `users.unlock`, `users.logoutAll`, `users.online` |
| API | `/users`, `/users/:id` and `/password`, `/unlock`, `/logout-all`, `/2fa-reset` under it, `/sessions` |
| Tables | `User`, `Session` |

<Picture src="workers.webp" text="All workers. A green dot means: online now." />

## Rules

- A worker belongs to one branch, or sees all branches.
- A worker is never deleted. He or she is turned off, and the history stays.
- You can only give a role that is not stronger than your own.
- You can only change a worker whose role is not stronger than your own.
- Only the super admin can make another super admin.

```code-of
src/modules/workers/service.ts # checkTarget
```

## After a change

Call `forgetSessions(userId)`, so the change works at once. When a driver is turned off or moved, call `freeLostTrips`, so the trips get a new driver.

## Online now

One row for each device: which browser, and when it was used last. "Online" means: did something in the last 5 minutes. A manager can log out one device or all devices. The helpers are in `src/lib/device.ts`.

<Picture src="online.webp" text="Who is logged in, and on which device." />
