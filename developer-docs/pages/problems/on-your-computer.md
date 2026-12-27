# Problems on your computer

## It does not start

| You see | Why | Do this |
| --- | --- | --- |
| `Can't reach database server` | PostgreSQL is not on | `docker compose up -d db` |
| `password authentication failed` | The password in `DATABASE_URL` is not the one of the database | Look at `DB_PASSWORD` and `DATABASE_URL` in `.env` |
| `The table ... does not exist` | New tables are missing | `npx prisma migrate deploy` |
| `Port 3000 is already in use` | Another program uses it | Close it, or `npx next dev -p 3005` |
| Types of Prisma are red everywhere | The types are old | `npx prisma generate`, then restart the editor |
| `Unsupported engine` or strange errors at install | Wrong Node | `nvm use`. It must be 22 |
| `Cannot find module` after `git pull` | New libraries | `npm install` |
| Nothing helps | Old files | Delete the folder `.next` and start again |

## Docker on Windows

| You see | Do this |
| --- | --- |
| "Something went wrong" in `start.bat` | Open Docker Desktop. Wait until it runs. Try again |
| The page does not open | Wait one more minute. The first start needs time |
| "Port is already allocated" | Another program uses port 3000 or 5432. Close it, or restart the computer |

In a **Linux terminal on Windows (WSL)** do not use the `.bat` files. Type the commands:

```sh
git pull
docker compose up -d --build
```

"docker: command not found" there? Docker Desktop > Settings > Resources > WSL integration: turn on your Linux, and open the terminal again.

"git pull" stops because of your own changes? `git stash -u`, then `git pull`, then `git stash pop`.

## I cannot log in

| | |
| --- | --- |
| Empty system, super admin | The phone and password from `.env`. They count only at the **first** start |
| Demo | `demo1234` for all |
| "This account is locked" | 5 wrong passwords. Wait an hour, or for a demo: `npm run demo:reset` |
| A 6-digit code is asked, and you have no app | `npm run reset-2fa -- +251900000000`. Then you set it up new |

## No messages come

This is right. Without Twilio keys nothing is sent. Look at the page Messages: each message is there, with the reason. The code of the public page or a reset code is in the text there or in the database.

## Photos do not show

Photos are in the folder `uploads`. Git does not take it. A photo from another computer is not on yours.

## The camera does not start

Browsers allow the camera only on `https` or on `localhost`. On your phone with `http://192.168...` it does not work. Type the code by hand, or use the [full test copy](/server/staging).

## Tests

| You see | Do this |
| --- | --- |
| `ECONNREFUSED ... 3100` | The test app is not on: [Run the tests](/tests/run) |
| Tests see old code | `npm run build` and start the test app again |
| Executable does not exist (Playwright) | `npx playwright install` |
| Tests fail only the second time | Start the test app again. It makes the data new |

## These docs do not start

| You see | Do this |
| --- | --- |
| Port 4000 is used | VitePress takes the next number. Look at the text in the window |
| A page is empty | Read the window. A drawing or a code block has a mistake |
| The build stops | `npm --prefix developer-docs run check` says which page and line |
