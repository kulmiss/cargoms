# Run and test the driver app

## What you need

- Flutter **3.50.4**. Another version can change the layout of the code, and then GitHub says no.
- Android Studio, for the Android tools
- A real Android phone with a cable. A pretend phone (emulator) works too, but its camera cannot scan well.

```sh
cd mobile/driver
flutter pub get
flutter doctor
```

`flutter doctor` tells you what is missing on your computer.

## On your phone, with your own server

1. Start the server on your computer: `npm run dev` in the main folder.
2. Phone and computer must be in the same Wi-Fi.
3. Find the address of your computer, like `192.168.1.20`.

```sh
flutter run --dart-define=SERVER=http://192.168.1.20:3000
```

An address without https works **only** in this test way. The real app takes only https.

Log in as a driver of the demo: `+251911000060`, password `demo1234`. To see a trip, log in on the website as the manager, make a batch and pick this driver.

## The tests

| Folder | What it tests | Command |
| --- | --- | --- |
| `mobile/driver/test` | The app with a pretend server. Fast | `flutter test` |
| `mobile/driver/test_live` | The app with a **real** test server | `flutter test test_live` |
| `mobile/driver/tool` | Makes the pictures of the screens | see below |

```sh
flutter analyze
dart format lib test test_live tool
flutter test
```

`mobile/driver/test/fake_server.dart` plays the server. You can turn the internet off in a test, send a red answer, or lose an answer on the way.

**With the real server:** in the main folder run `npm run build` and `scripts/test-server.sh`. Then `flutter test test_live` in `mobile/driver`. These tests change the data, so start the test server again before each run.

**Pictures:** `flutter test --update-goldens tool/pictures_test.dart`.

GitHub runs the tests for every change, also when only the server changed. So the app and the server always fit together. See [Checks on GitHub](/tests/github).

## Test by hand before a new version

- [ ] Scan 5 boxes with the internet off. Close the app. Open it. Turn the internet on. All 5 are on the server.
- [ ] Scan the same box two times.
- [ ] Scan a box of another trip. The screen is red and says STOP.
- [ ] Type a code by hand.
- [ ] Start a damage form, take a photo, press the home button, come back.
- [ ] Type 5 wrong PINs.
- [ ] Turn "Driver app" off on the website. The app says that it is turned off, and nothing is lost.
