# What the driver app is

A small Android app only for drivers. A driver takes boxes to the airport, and brings boxes from the airport to the branches. The app shows the trips and scans the boxes. **It also works without internet.**

<Picture src="app-screens-1.webp" text="Log in, the PIN, and My trips." />

| | |
| --- | --- |
| Folder | `mobile/driver` |
| Made with | Flutter 3.50.4 (language: Dart) |
| Phones | Android 7 and newer |
| Name for Android | `com.cargoms.driver` (never change it) |
| Switches on the server | `driver_app` and `drivers` |
| Right | `trips.drive` |

## Why an app, when there is a website?

The website works on phones too, and drivers can use it. But at the airport there is often no internet. A website cannot keep 80 scans safe on the phone, and it cannot ring when it is closed. The app can.

## The most important idea

**All rules stay on the server.** The app shows, scans and sends. It does not decide. When a rule changes on the server, we do not need a new app on every phone.

The phone checks only two things by itself, because the driver needs the answer at once: is this box in this trip, and does it go to this branch?

```mermaid
flowchart LR
  subgraph Phone
    S[Screens] --> A[AppState]
    A --> O[Outbox<br/>waits for internet]
    A --> F[(Files on the phone)]
    O --> F
    O --> P[Api]
    A --> P
  end
  P -->|https| R[CargoMS server]
  R -->|alert| G[Firebase] --> Phone
```

## What a driver does

| Step | Trip to the airport | Trip from the airport |
| --- | --- | --- |
| 1 | Scan each box when you take it at the branch (`BRANCH_OUT`) | Scan each box when you take it at the airport (`AIRPORT_IN`) |
| 2 | Scan each box when you give it at the airport (`AIRPORT_OUT`) | Scan each box when you give it to the branch (`BRANCH_GIVEN`) |
| 3 | Add the air waybill (number and photo) and the flight number | Show the air waybill number at the airport |

Problems on the way: broken box, lost box, "I am late". The branch gets an alert.

::: tip "Given to the branch" does not make an item ready
Only the branch can do this, with its own scan "In at branch". So the driver and the branch both say yes, and a missing box is found at once.
:::

## The parts on the server

| File | What it does |
| --- | --- |
| `src/app/api/v1/trips/route.ts` | The trips of this driver, with all boxes |
| `src/app/api/v1/scan/many/route.ts` | Many scans at once, also old ones |
| `src/modules/drivers/service.ts` | Trips, late and lost reports |
| `src/modules/push/service.ts` | Rings the phone |
| `docs/API.md` | The part "Driver app" says what the app may ask |

Next: [Run and test it](/driver-app/run-and-test).
