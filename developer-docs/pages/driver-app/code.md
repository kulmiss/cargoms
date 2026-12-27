# How the code of the app is built

The app has only about 3,700 lines. There is no big framework in it. You can read all of it in one day.

## Where it starts

`mobile/driver/lib/main.dart` makes the parts and starts the app:

```code-of
mobile/driver/lib/main.dart from "Future<void> main()" to "rescuePhotos"
```

`mobile/driver/lib/app.dart` shows one screen for each **stage**, asks the server every 45 seconds, and locks the app after 5 minutes away.

```mermaid
stateDiagram-v2
  [*] --> loading
  loading --> server: no address yet
  loading --> login: not logged in
  loading --> pin: logged in before
  server --> login
  login --> newPin: password is right
  newPin --> home
  pin --> home: right PIN
  pin --> login: 5 wrong PINs
  home --> pin: 5 minutes away
  home --> off: app turned off on the website
  off --> home: turned on again
```

## The core: `mobile/driver/lib/core`

| File | What it does |
| --- | --- |
| `mobile/driver/lib/core/app_state.dart` | **The heart.** Stage, login, trips, scan, alerts, half-filled forms. All screens read from it |
| `mobile/driver/lib/core/outbox.dart` | Everything that waits for internet. See [Work without internet](/driver-app/offline) |
| `mobile/driver/lib/core/api.dart` | Talks to the server. Makes easy texts from errors |
| `mobile/driver/lib/core/models.dart` | `Trip`, `Stop`, `Box`, `Me`, `Company`, and the 4 scan steps |
| `mobile/driver/lib/core/store.dart` | Files on the phone. `Secrets` = the locked box of the phone, for the login and the PIN |
| `mobile/driver/lib/core/pin.dart` | The PIN: 4 numbers, 5 tries |
| `mobile/driver/lib/core/sticker.dart` | Reads a QR code or a typed code. **The same rules as `src/modules/scan/parse.ts`. Change both** |
| `mobile/driver/lib/core/push.dart` | Alerts that ring. See [Alerts on the phone](/driver-app/push) |
| `mobile/driver/lib/core/phone.dart` | Camera, calls, sounds and shaking. Tests put a pretend phone here |

The screens are on [their own page](/driver-app/screens).

## How a screen gets new data

`AppState` is a `ChangeNotifier`: when something changes it calls `notifyListeners()`, and the open screen draws again. A screen reads it with `AppScope.of(context)`. That is all.

## The login

The app sends `app: "driver"` with the password. The server gives a key (token). It is saved in the locked box of the phone. The login ends after 30 days, or when a manager ends it.

The PIN is **only on the phone**. The server does not know it. It opens the app fast without the long password. The phone does not keep the PIN itself, only a scrambled number made from it:

```code-of
mobile/driver/lib/core/pin.dart from "static String _hash" to "return base64Encode"
```

A wrong try is counted **before** the PIN is checked. So closing the app fast does not give a free try.

## Errors

`ApiError` has a text in easy English that can be shown as it is. The important question is `tryLater`:

```code-of
mobile/driver/lib/core/api.dart from "bool get offline" to "bool get tryLater"
```

`true` = nothing was saved because of the way or the server, so it stays on the phone and goes later. `false` = the server said no, and the driver must read why.

## When CargoMS answers, but not well

`online = false` means: no internet. `trouble` holds a text when the server **did** answer, but with a problem. My trips shows it. So a driver with good internet never reads "No internet".

## Old phones

Android 7.0 does not know the company Let's Encrypt, which made the https certificate of most servers. So the app brings two **public** certificates along in `mobile/driver/assets`. They are not secret.
