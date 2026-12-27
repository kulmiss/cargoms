# Driver app

The phone app for drivers (Android 7 and newer), made with Flutter 3.50.4. It uses the CargoMS server: see "Driver app" in `docs/API.md`.

| Folder | What is in it |
|---|---|
| `lib/core/` | Login, PIN, trips, the list of things that wait for internet (`outbox.dart`), alerts |
| `lib/screens/` | The pages |
| `test/` | Tests with a pretend server |
| `test_live/` | Tests with a real test copy of the server |
| `tool/` | Makes the pictures for the guide |

## Test

```sh
flutter analyze && flutter test
```

**With the real server:** in the main folder run `npm run build` and `scripts/test-server.sh`. Then here: `flutter test test_live`. The tests change the test data, so start the test server again before each run.

**Pictures:** `flutter test --update-goldens tool/pictures_test.dart`. They come in `tool/pictures/`. (Change the `fonts` folder in the file if Flutter is not in `/opt/flutter`.)

**On your phone:** `flutter run --dart-define=SERVER=http://YOUR-COMPUTER:3000`. An address without https works only in this test way.

## Make the app file (APK)

1. **Signing key** (one time for ever). Android takes an update only when it has the same key as the old app. Keep the key and its password in two safe places. Never put them on GitHub.

   ```sh
   keytool -genkeypair -v -keystore driver-app.jks -alias driver -keyalg RSA -keysize 4096 -validity 10000
   ```

   Then make `android/key.properties` (Git does not take it):

   ```
   storeFile=/safe/place/driver-app.jks
   storePassword=...
   keyAlias=driver
   keyPassword=...
   ```

2. **Phone alerts** (you can skip this). In your Firebase project add an Android app with the name `com.cargoms.driver`. Put the file `google-services.json` in `android/app/`. The server needs its own key too: Settings > Driver phone alerts. Without this, alerts come only while the app is open.

3. **Make a new number** for each update: `version: 1.0.1+2` in `pubspec.yaml`. The number after `+` must go up.

4. **Build:**

   ```sh
   flutter build apk --release --split-per-abi --target-platform android-arm,android-arm64 \
     --dart-define=SERVER=https://your-address.com --android-project-arg=appName="Your Company Driver"
   ```

   You get two files in `build/app/outputs/flutter-apk/`: `armeabi-v7a` for old phones and `arm64-v8a` for newer phones. If a phone says "App not installed", use the other file. Very new phones take only `arm64-v8a`.

   Without `SERVER`, the driver types the web address one time.

For Google Play: `flutter build appbundle` with the same options.
