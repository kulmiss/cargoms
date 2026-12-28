# Screens of the driver app

All screens are in `mobile/driver/lib/screens`.

<Picture src="app-screens-2.webp" text="One trip, a good scan (green), and a wrong box (red, STOP)." />

| File | Screens |
| --- | --- |
| `mobile/driver/lib/screens/login.dart` | Web address, phone and password, new PIN, PIN, "The app is turned off" |
| `mobile/driver/lib/screens/home.dart` | My trips, and the menu (Not sent yet, Help, Lock, Log out) |
| `mobile/driver/lib/screens/trip.dart` | One trip: steps, call buttons, air waybill, all boxes |
| `mobile/driver/lib/screens/scan.dart` | Camera, big answer, boxes that are missing, type a code |
| `mobile/driver/lib/screens/forms.dart` | Air waybill and flight number, and a problem: broken box, lost box, I am late |
| `mobile/driver/lib/screens/waiting.dart` | What was not sent yet, and what the server did not take |
| `mobile/driver/lib/screens/alerts.dart` | New trip, changed trip, cancelled trip |
| `mobile/driver/lib/screens/help.dart` | Short help. The texts are in this file |
| `mobile/driver/lib/screens/widgets.dart` | Shared parts: big button, colored notes, progress, page frame, yes or no question |

## The scan answer

| Color | What it means |
| --- | --- |
| Green | Saved on the server |
| Yellow | Saved on this phone. It goes later |
| Blue | You scanned this box before. Nothing changed |
| Red | STOP. Wrong box, wrong branch, or not a box code |

Every answer shakes the phone and makes a sound: short for good, long for red. The driver may not look at the screen. The sounds are made in `mobile/driver/android/app/src/main/kotlin/com/cargoms/driver/MainActivity.kt`, because the alert sound of Flutter is silent on Android. In Dart you call `phone.signal(Signal.no)`. A silent phone stays silent, but it still shakes.

The screen stays on while the driver scans (`ScreenOn` in `mobile/driver/lib/core/phone.dart`). After 3 minutes without a sticker the phone does as always, so a forgotten phone still goes dark.

The camera sees the same sticker many times in one second. The app counts it one time: the same code in 3 seconds is ignored.

Before the server is asked, `scan()` in `mobile/driver/lib/core/app_state.dart` looks at the list on the phone. So a wrong box is red also without internet. A box that is not on the list may be new, so with internet the app gets the newest list first.

## Rules for these screens

- **Big.** Buttons are 54 high or more, text is 16 or more. Drivers stand in the sun, with a box in the other hand.
- **One thing at a time.** One main button on each screen.
- **Easy English**, the same words as on the website.
- **The color and logo of the company** come from Settings. The app has no company name in the code.
- Only up and down, not on the side.
- After a change, test with big letters in the phone settings.

## Add a screen

1. Make a new file in `mobile/driver/lib/screens`, or add it to one that fits. Use `AppPage` from `widgets.dart` for the frame.
2. Read data with `AppScope.of(context)`. Open the screen with `open(context, ...)`.
3. Does it send something? Then use the outbox, not `api.post`. Add the new type in `_sendForm`.
4. Write a test in `mobile/driver/test/screens_test.dart`, with internet and without.
5. Is it something new for drivers? Add it to `help.dart`.
