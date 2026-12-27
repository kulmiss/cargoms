# Build and give a new version

The app is not in the Play Store. You make a file (APK) and give it to the drivers.

::: danger The signing key
Android takes an update only when it has the **same key** as the app on the phone. If the key is lost, nobody can update: every driver must delete the app and install a new one. Scans that were not sent are then lost.

- The key and its passwords are **not** in the code. Ask the owner where they are.
- Keep them in two safe places.
- Never put them on GitHub, in a chat, or in these docs.
- **Never make a new key for an update.**
:::

## 1. Get ready

Make the file `key.properties` in `mobile/driver/android` on your computer. Git does not take it. It says where the key is. The lines are in `mobile/driver/README.md`.

Do you want alerts that ring? Then `google-services.json` must be in `mobile/driver/android/app`. See [Alerts on the phone](/driver-app/push).

## 2. New version number

In `mobile/driver/pubspec.yaml`:

```yaml
version: 1.0.1+2
```

`1.0.1` is for people. The number after `+` is for Android. **It must go up each time**, or the phone does not take the update.

## 3. Build

```sh
cd mobile/driver
flutter build apk --release --split-per-abi --target-platform android-arm,android-arm64 \
  --dart-define=SERVER=https://your-address.com \
  --android-project-arg=appName="Your Company Driver"
```

| Option | What it does |
| --- | --- |
| `--split-per-abi` | One file for old phones, one for new phones. Each is smaller |
| `SERVER=` | The address is inside, so the driver never types it. Without it, the driver types it one time |
| `appName=` | The name under the icon |

You find two files in `build/app/outputs/flutter-apk`:

| File name has | For |
| --- | --- |
| `arm64-v8a` | Newer phones. Try this one first |
| `armeabi-v7a` | Old phones |

"App not installed" on the phone? Use the other file.

::: warning Without key.properties you get a test app
The build works, but with a test key. It looks the same. **Never give this file to drivers.** The next real version will not install over it.
:::

## 4. Test it on a real phone

Install it **over** the old version, not after deleting it. Then do the list on [Run and test it](/driver-app/run-and-test).

## 5. Give it to the drivers

- First to one driver for one day. Then to all.
- Tell them: open the app with internet first, so nothing waits. Then install. **Do not delete the old app.**
- The phone asks to allow apps from "unknown sources". This is normal for an app that is not from the Play Store.

## The server and old apps

Not all drivers update on the same day. So:

- The server must still work with the old app. Add new fields, do not take fields away.
- First update the server, then the app.
- `docs/API.md`, part "Driver app", says what the app uses.

## Google Play later?

`flutter build appbundle` with the same options makes the file for the store. The Play Store needs a paid account of the company, and a page about privacy.
