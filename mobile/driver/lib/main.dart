import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:http/io_client.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';

import 'app.dart';
import 'core/api.dart';
import 'core/app_state.dart';
import 'core/phone.dart';
import 'core/push.dart';
import 'core/store.dart';

/// Put in when the app file is made: --dart-define=SERVER=https://cargo.example.com
const _server = String.fromEnvironment('SERVER');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  final state = AppState(
    store: Store(await getApplicationSupportDirectory()),
    secrets: const PhoneSecrets(),
    api: Api(server: _server, client: IOClient(await _safeClient())),
    fixedServer: _server,
  );
  runApp(DriverApp(state));
  // The app does not wait for Google.
  unawaited(startPush(state));
  await state.start();
  await state.rescuePhotos(await phone.lostPhotos());
}

/// Old phones (Android 7.0) do not know the company that makes most free https certificates (Let's Encrypt).
/// The app brings its public certificates along.
Future<HttpClient> _safeClient() async {
  final context = SecurityContext(withTrustedRoots: true);
  for (final file in ['isrg-root-x1', 'isrg-root-x2']) {
    final pem = await rootBundle.load('assets/$file.pem');
    try {
      context.setTrustedCertificatesBytes(pem.buffer.asUint8List());
    } on TlsException {
      // The phone has it already.
    }
  }
  return HttpClient(context: context)..connectionTimeout = const Duration(seconds: 12);
}
