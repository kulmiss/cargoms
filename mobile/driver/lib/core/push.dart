import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

import 'api.dart';
import 'app_state.dart';

/// Alerts that ring when the app is closed. They need Firebase (a free service of Google) and Google Play services.
/// Without them the app works the same, but alerts come only while the app is open.
Future<void> startPush(AppState app) async {
  final FirebaseMessaging google;
  try {
    // The data comes from android/app/google-services.json, put in when the app file is made.
    await Firebase.initializeApp();
    google = FirebaseMessaging.instance;
  } catch (e) {
    debugPrint('No phone alerts: $e');
    return;
  }

  // Google answers with the number of this app on this phone. The server sends the alerts there.
  google.onRegistered.listen((phoneId) async {
    if (app.api.token == null) return;
    try {
      await app.api.post('/push/phone', {'phoneId': phoneId});
    } on ApiError {
      // No internet. It is told again at the next start.
    }
  });
  app.onLogin = () async {
    try {
      await google.requestPermission(); // Android 13 and newer ask the driver one time
      await google.register();
    } catch (e) {
      debugPrint('No phone alerts now: $e'); // for example a phone without Google Play
    }
  };
  // The app is open: it shows the alert itself.
  FirebaseMessaging.onMessage.listen((_) => app.refresh());
  // The driver was faster than Google.
  if (app.stage == Stage.home) await app.onLogin?.call();
}
