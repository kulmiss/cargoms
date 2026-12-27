# Drivers and trips

A driver takes boxes to the airport and brings boxes from the airport. A driver works for all branches in one city.

| | |
| --- | --- |
| Page | `/trips` (My trips), and the [driver app](/driver-app/overview) |
| Right | `trips.drive` |
| Switches | `drivers` (needs `batches`), `driver_app` (needs `drivers`) |
| API | `GET /trips`, `POST /trips/:id/waybill`, `POST /trips/:id/report`, `GET /drivers`, `POST /batches/:id/driver` |
| Tables | `Batch.driverOutId`, `Batch.driverInId`, `DriverReport` |

<Picture src="trips.webp" text="My trips on the website." />

## Two drivers for one batch

```mermaid
flowchart LR
  A["Branch in Addis"] -->|"driverOut"| B["Airport Addis"]
  B -->|airplane| C["Airport Dire Dawa"]
  C -->|"driverIn"| D["Branch in Dire Dawa"]
```

- `driverOut` is picked by the sending branch.
- `driverIn` is picked by a branch in the arrival city. This trip shows only after the batch left.
- One driver in the city? He is picked by himself (`onlyDriver`).

## What a driver sees

Only the own trips and the boxes in them. No money, no prices, no customers.

## Alerts for a driver

`tellDriver` in `src/modules/drivers/service.ts` makes an alert that only this driver sees: new trip, changed trip, cancelled trip. It also goes to the phone, if Firebase is set up.

## Rules

- A driver can scan only boxes of the own trips. The server checks it.
- After giving the boxes, the driver types the **air waybill number** and can take a photo. In the same form the driver can write or correct the **flight number**. Then the driver at the other airport gets an alert.
- A driver can tell about a lost box or a late trip. This only informs the branch.
- A driver who is turned off or moves to another city comes off all open trips. The branch gets an alert to pick a new one (`freeLostTrips`).
- When "Drivers" is off, a manager gives the batch to the airline with a button.
