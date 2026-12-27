# Alerts on the phone

When a manager gives a driver a trip, the phone rings. There are two ways:

| | App is open | App is closed |
| --- | --- | --- |
| How | The app asks the server every 45 seconds | Firebase (free, from Google) rings the phone |
| Needs | Nothing | Firebase set up, and Google Play services on the phone |

**Without Firebase all works, but alerts come only while the app is open.**

```mermaid
sequenceDiagram
  participant M as Manager
  participant S as CargoMS server
  participant G as Firebase (Google)
  participant P as Phone
  P->>G: which number do I have?
  G-->>P: a number for this app on this phone
  P->>S: POST /push/phone
  M->>S: gives a trip to the driver
  S->>S: saves the alert for this driver
  S->>G: title and text, for this number
  G->>P: rings
```

## On the server

| File | What it does |
| --- | --- |
| `src/modules/push/config.ts` | Keeps the Firebase key, locked (encrypted) |
| `src/modules/push/service.ts` | Sends the alert to Google |
| `src/app/api/v1/push/phone/route.ts` | The phone says its number |
| `src/modules/settings/ui/phone-alerts.tsx` | Settings > Driver phone alerts (super admin only) |

The phone number of Firebase is saved with the **login**, not with the worker. When the login ends, the alerts end.

## In the app

```code-of
mobile/driver/lib/core/push.dart
```

If anything is missing (no Firebase file, no Google Play), the app writes one line in the log and goes on. It must never stop the driver.

## Set up Firebase (one time)

There are **two different keys** from Google. Do not mix them.

| File | Where it goes | Secret? |
| --- | --- | --- |
| `google-services.json` | In `mobile/driver/android/app`, before you build the app | Not very, but Git does not take it |
| The key of the service account (a JSON file) | Paste it in Settings > Driver phone alerts | **Yes. Never in Git, never in a chat** |

1. Make a project at [console.firebase.google.com](https://console.firebase.google.com). It is free.
2. Add an Android app with the name `com.cargoms.driver`. Download `google-services.json`.
3. Project settings > Service accounts > make a new private key. The super admin pastes it on the website.
4. Build the app again.

## It does not ring?

1. Does the bell on the **website** show the alert for this driver? If not, the problem is the alert, not the phone.
2. Settings > Driver phone alerts: is a key saved?
3. Was the app built **with** `google-services.json`?
4. Did the driver open the app one time after the login, with internet?
5. Phone Settings > Apps: are notifications allowed? Some phones stop apps to save the battery.
