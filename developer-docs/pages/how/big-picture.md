# The big picture

## The parts

```mermaid
flowchart TB
  subgraph People
    W["Workers<br/>(browser)"]
    C["Customers<br/>(browser)"]
    D["Drivers<br/>(Android app)"]
  end
  subgraph Server
    CA["Caddy<br/>https"]
    APP["The app<br/>Next.js: pages + API + jobs"]
    DB[("PostgreSQL<br/>database")]
    F["Photos<br/>folder or cloud"]
    B["Backup box"]
  end
  subgraph Outside
    T["Twilio<br/>WhatsApp, SMS"]
    TG["Telegram<br/>alerts for the owner"]
    FB["Firebase<br/>alerts on phones"]
    H["Outside checker<br/>is the server alive?"]
  end
  W --> CA
  C --> CA
  D --> CA
  CA --> APP
  APP --> DB
  APP --> F
  APP --> T
  APP --> TG
  APP --> FB
  APP --> H
  B --> DB
  B --> F
```

There is **one app**. It makes the pages, it answers the API, and it does the background jobs. There is no second server for jobs and no queue program. This keeps it simple: one thing to start, one thing to watch.

## The tools, and how we use each one

| Tool | What we use it for |
| --- | --- |
| **Next.js 16** (App Router) | Pages in `src/app`, API in `src/app/api/v1`. No Server Actions: every change goes through the API, so the driver app can use the same addresses |
| **React 19** | The screens. Most staff pages are client components that load data from the API |
| **TypeScript 7** | Types everywhere. `any` is not allowed |
| **Tailwind 4** | The look. Colors are variables in `src/app/globals.css` |
| **SWR** | Loads data for a screen and keeps it fresh |
| **Zod 4** | Checks everything that comes in from outside |
| **Prisma 6** | Talks to the database. Tables are in `prisma/schema.prisma` |
| **PostgreSQL 16** | The database |
| **Twilio** | Sends WhatsApp and SMS |
| **Vitest** and **Playwright** | Tests |
| **Docker** and **Caddy** | The server. Caddy makes https by itself |
| **Flutter** | The driver app |

::: warning Next.js 16 is new
Many guides on the internet are for older versions. The right guides are in `node_modules/next/dist/docs/`. One example: the file that runs before each request is `src/proxy.ts`. In older versions it was named middleware.
:::

## The layers

Every feature has the same shape. When you know one, you know all.

```mermaid
flowchart TB
  P["Page<br/>src/app/(app)/.../page.tsx"] -->|"useSWR, api()"| R["Route<br/>src/app/api/v1/.../route.ts"]
  R -->|"checks login, right, feature, form"| S["Service<br/>src/modules/.../service.ts"]
  S -->|"rules, money, order of steps"| DB[("Database")]
  S --> L["Activity Log, alerts, messages"]
```

- **Page:** what people see. It has no business rules that matter for safety.
- **Route:** short. It says who may call it, checks the form, and calls a service.
- **Service:** the rules. Anything that two routes need lives here.
- Small features have no service. Then the route has the rules itself. That is fine.

## What starts when the app starts

`src/instrumentation.ts` runs one time at the start:

```code-of
src/instrumentation.ts
```

It stops the app when the server is not safe (no https, an easy database password). Then it starts the [background jobs](/how/jobs).

## Before each page

`src/proxy.ts` runs before each request. It sends http to https, and it adds the safety header (CSP).

```code-of
src/proxy.ts
```

## Next

[Folders](/how/folders), then [The life of one request](/how/request).
