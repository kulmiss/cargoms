import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:cargoms_driver/core/api.dart';
import 'package:cargoms_driver/core/app_state.dart';
import 'package:cargoms_driver/core/models.dart';
import 'package:cargoms_driver/core/phone.dart';
import 'package:cargoms_driver/core/store.dart';
import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// A pretend CargoMS. It answers like the real one (docs/API.md), so the tests need no internet.
class FakeServer {
  bool internet = true;
  bool loginOk = true;
  String scanText = 'Saved it.';
  Map<String, bool> features = {'driver_app': true, 'drivers': true, 'scan': true, 'damage': true};
  String userId = 'u1';
  List<Json> trips = [];
  List<Json> alerts = [];

  /// Every call: "POST /scan/many".
  final calls = <String>[];
  final bodies = <String, List<Json>>{};
  final formKeys = <String?>[];

  /// Special answers, like {'POST /scan/many': (body) => ...}.
  final answers = <String, FutureOr<http.Response> Function(Json body)>{};

  int count(String call) => calls.where((c) => c == call).length;

  static http.Response json(Object body, [int status = 200]) =>
      http.Response.bytes(utf8.encode(jsonEncode(body)), status);
  static http.Response error(int status, String text) => json({'error': text}, status);

  late final client = MockClient((r) async {
    if (!internet) throw const SocketException('no internet');
    final path = r.url.path.replaceFirst('/api/v1', '');
    final call = '${r.method} $path';
    calls.add(call);
    final isJson = r.headers['content-type']?.startsWith('application/json') ?? false;
    final body = isJson && r.body.isNotEmpty ? jsonDecode(r.body) as Json : <String, dynamic>{};
    (bodies[call] ??= []).add(body);
    if (r.method == 'POST') formKeys.add(r.headers['x-form-key']);
    final public = path == '/settings/public' || path.startsWith('/auth/login');
    if (!public && (!loginOk || r.headers['authorization'] != 'Bearer token-$userId')) {
      return error(401, 'Please log in again.');
    }
    final special = answers[call];
    if (special != null) return await special(body);
    if (!public && path != '/auth/me' && features['driver_app'] != true) {
      return error(403, 'The driver app is turned off. Please use the website, or ask your manager.');
    }
    switch (call) {
      case 'GET /settings/public':
        return json({'branding': branding});
      case 'POST /auth/login':
        if (body['password'] != 'right') return error(401, 'Wrong phone number or password.');
        return json({'ok': true, 'token': 'token-$userId'});
      case 'GET /auth/me':
        return json({
          'user': {'id': userId, 'name': 'Dawit Bekele'},
          'features': features,
          'branding': branding,
        });
      case 'GET /trips':
        return json({'trips': trips});
      case 'GET /alerts':
        return json({'alerts': alerts, 'unread': alerts.length});
      case 'POST /scan/many':
        for (final s in (body['scans'] as List).cast<Json>()) {
          for (final b in trips.expand((t) => t['boxList'] as List).cast<Json>()) {
            if ('${b['code']}-${b['box']}' != s['text']) continue;
            Box(b).mark(ScanStep.of(s['step'] as String));
          }
        }
        return json({
          'answers': [
            for (final s in body['scans'] as List)
              {'id': s['id'], 'ok': true, 'already': false, 'message': scanText},
          ],
        });
      case 'POST /uploads':
        return json({'url': '/api/v1/files/${r.url.queryParameters['folder']}/${calls.length}.jpg'});
      case 'GET /damage/item':
        return json({
          'shipment': {'id': 's1', 'box': 1, 'boxes': <Json>[]},
        });
    }
    return json({'ok': true});
  });

  Json branding = {'name': 'Blue Nile Cargo', 'brandColor': '#0f766e', 'logoUrl': null};
}

class MemorySecrets implements Secrets {
  final all = <String, String>{};

  @override
  Future<String?> read(String key) async => all[key];
  @override
  Future<void> write(String key, String value) async => all[key] = value;
  @override
  Future<void> remove(String key) async => all.remove(key);
}

/// No real camera. A test calls [see] when the camera "sees" a sticker.
class FakePhone extends PhoneTools {
  String? photo;

  /// The camera stays open until this is ready.
  Future<String?>? slowPhoto;
  String? called;
  final signals = <Signal>[];
  late void Function(String text) see;

  @override
  Future<String?> takePhoto() async => slowPhoto ?? photo;
  @override
  Future<List<String>> lostPhotos() async => [];
  @override
  Future<void> signal(Signal s) async => signals.add(s);
  @override
  Future<void> call(String number) async => called = number;
  @override
  Widget scanner(void Function(String text) onCode) {
    see = onCode;
    return const SizedBox.expand();
  }
}

Json box(
  String code,
  int number, {
  String to = 'b1',
  String? old,
  bool taken = false,
  bool out = false,
  bool airport = false,
  bool given = false,
  bool lost = false,
}) => {
  'code': code,
  'oldCode': old,
  'box': number,
  'toBranchId': to,
  'taken': taken,
  'out': out,
  'airport': airport,
  'given': given,
  'branchIn': false,
  'lost': lost,
};

Json tripOut({String id = 'OUT1', List<Json>? boxes, bool done = false}) => {
  'batchId': id,
  'code': 'B-$id',
  'kind': 'OUT',
  'status': 'AT_BRANCH',
  'flightNumber': 'ET302',
  'awbNumber': null,
  'awbPhotoUrl': null,
  'from': {
    'branch': 'Addis Ababa Bole',
    'address': 'Bole Road 12',
    'phone': '+251911000010',
    'city': 'Addis Ababa',
  },
  'toCity': 'Dire Dawa',
  'items': 2,
  'codes': ['ADD-10001', 'ADD-10002'],
  'done': done,
  'boxList': boxes ?? [box('ADD-10001', 1), box('ADD-10001', 2), box('ADD-10002', 1)],
};

Json tripIn({String id = 'IN1', List<Json>? boxes}) => {
  ...tripOut(id: id),
  'kind': 'IN',
  'status': 'AT_AIRPORT',
  'codes': ['ADD-20001', 'ADD-20002'],
  'stops': [
    {
      'id': 'b1',
      'name': 'Dire Dawa Center',
      'address': 'Station Street 4',
      'phone': '+251911000020',
      'boxes': 1,
    },
    {'id': 'b2', 'name': 'Dire Dawa Airport Road', 'address': 'Airport Road', 'phone': '', 'boxes': 1},
  ],
  'boxList': boxes ?? [box('ADD-20001', 1), box('ADD-20002', 1, to: 'b2', old: 'JIJ-77777')],
};

/// The app with the pretend server. Call it again with the same folder and secrets = the app was closed and opened.
class Kit {
  Kit({FakeServer? server, Directory? dir, MemorySecrets? secrets})
    : server = server ?? FakeServer(),
      dir = dir ?? Directory.systemTemp.createTempSync('driver-app'),
      secrets = secrets ?? MemorySecrets() {
    app = AppState(
      store: Store(this.dir),
      secrets: this.secrets,
      api: Api(server: 'https://cargo.test', client: this.server.client),
      fixedServer: 'https://cargo.test',
    );
  }

  final FakeServer server;
  final Directory dir;
  final MemorySecrets secrets;
  late final AppState app;

  Kit reopen() => Kit(server: server, dir: dir, secrets: secrets);

  /// Logged in, with a PIN, and the trips are here.
  Future<Kit> home() async {
    await app.start();
    await app.login('0911000060', 'right');
    await app.savePin('2580');
    await app.refresh();
    return this;
  }

  File photo([String name = 'p']) => File('${dir.path}/$name-camera.jpg')..writeAsBytesSync([1, 2, 3]);
}
