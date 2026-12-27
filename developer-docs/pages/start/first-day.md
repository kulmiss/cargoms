# Day 1: run it on your computer

There are two ways. Pick one.

| Way | Good for | You need |
| --- | --- | --- |
| **A. Docker** | Look at the system. Click around. | Docker Desktop, Git |
| **B. Node** | Change the code. | Node 22, PostgreSQL 16, Git |

Most developers use **B**, and use Docker only for the database.

## Way A: Docker (the easy one)

```sh
git clone https://github.com/kulmiss/cargoms.git
cd cargoms
cp .env.example .env
docker compose up -d --build
```

On Windows you can double-click `start.bat`. The first start takes 5 to 10 minutes.

| Address | What it is |
| --- | --- |
| `http://localhost:3000` | The real system. It starts **empty** |
| `http://localhost:3001` | The demo website. It is full of made-up data |

::: tip Start with the demo
Open the demo website first. The password of every demo account is `demo1234`.
:::

## Way B: Node (to change the code)

### 1. Get the tools

- **Node 22.** With `nvm` you type `nvm use`. It reads the version from `.nvmrc`.
- **PostgreSQL 16.** The easy way is only the database from our Docker file:

```sh
docker compose up -d db
```

### 2. Get the code and the libraries

```sh
git clone https://github.com/kulmiss/cargoms.git
cd cargoms
npm install
cp .env.example .env
```

`.env` holds the settings of your computer. Git never saves this file. For your first day the example values are fine. All settings are on [All .env settings](/reference/made/env).

### 3. Make the tables and start

For an **empty** system:

```sh
npx prisma migrate deploy
npx tsx prisma/seed.ts
npm run dev
```

For a system with **made-up data** (better for a first look), use a second database. In `.env` set `DATABASE_URL` to a new name, like `.../cargoms_demo`, and set `DEMO_MODE="true"`. Then:

```sh
npm run demo:reset
npm run dev
```

::: danger This command deletes the database
`npm run demo:reset` empties the database that is in `DATABASE_URL`, and fills it again. Look at `.env` two times before you run it. Never run it on a server.
:::

Open `http://localhost:3000`.

## Demo accounts

The password of all of them is `demo1234`. In the demo you do not need a second login code.

| Phone | Who |
| --- | --- |
| `+251900000000` | Super admin |
| `+251911000001` | Owner |
| `+251911000010` | Branch manager, Bole branch in Addis Ababa |
| `+251911000011` | Counter worker, Bole branch |
| `+251911000020` | Branch manager, Dire Dawa |
| `+251911000060` | Driver, Addis Ababa |

More accounts are in `prisma/seed-demo.ts`.

## Do one full trip

This is the best way to learn the system. Take 20 minutes.

1. Log in as the **counter worker** in Addis Ababa. Save a new shipment to Dire Dawa. Look at the receipt and the stickers.
2. Log in as the **manager** in Addis Ababa. Make a flight batch to Dire Dawa. Add your item.
3. On the batch page press "Given to airline", then "Yes, the airline has them".
4. Log in as the **manager in Dire Dawa**. Open Scan. Pick "In at branch". Type the box code, for example `ADD-12345-1`.
5. The item is now "Ready". Open Pick up and give it out.
6. Log in as the **owner**. Look at Reports and at the Activity Log. Find everything you did.

A script does the same trip in one minute. It is a good check that all works:

```sh
npm run smoke -- http://localhost:3001
```

## Open these docs

```sh
npm run docs
```

The website opens at `http://localhost:4000`. Only you can see it.

## It does not start?

See [Problems on your computer](/problems/on-your-computer).
