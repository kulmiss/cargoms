// The app against a real CargoMS test copy (not a pretend one). See README.md, "Test with the real server".
import 'dart:convert';
import 'dart:io';

import 'package:cargoms_driver/core/api.dart';
import 'package:cargoms_driver/core/app_state.dart';
import 'package:cargoms_driver/core/models.dart';
import 'package:cargoms_driver/core/outbox.dart';
import 'package:cargoms_driver/core/store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import '../test/fake_server.dart' show MemorySecrets;

const server = String.fromEnvironment('SERVER', defaultValue: 'http://localhost:3100');

/// Internet that can be turned off.
class Net extends http.BaseClient {
  final _real = http.Client();
  bool on = true;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest r) =>
      on ? _real.send(r) : throw const SocketException('no internet');
}

typedef Driver = ({AppState app, Net net});

Future<Driver> driver(String phone) async {
  final net = Net();
  final app = AppState(
    store: Store(Directory.systemTemp.createTempSync('live')),
    secrets: MemorySecrets(),
    api: Api(server: server, client: net),
    fixedServer: server,
  );
  await app.start();
  await app.login(phone, 'demo1234');
  await app.savePin('2580');
  await app.refresh();
  return (app: app, net: net);
}

Future<Api> manager(String phone) async {
  final api = Api(server: server);
  api.token = (await api.post('/auth/login', {'phone': phone, 'password': 'demo1234'}))['token'] as String;
  return api;
}

// The smallest real photo: 1 x 1 PNG.
final photo = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
);

String newPhoto() =>
    (File('${Directory.systemTemp.createTempSync('photo').path}/p.jpg')..writeAsBytesSync(photo)).path;

void main() {
  test('company, trips, scans, waybill, reports, alerts: from the branch to the pickup branch', () async {
    final out = await driver('0911000060');
    expect(out.app.stage, Stage.home);
    expect(out.app.company.name, isNotEmpty);
    expect(out.app.online, true);
    final trip = out.app.trips.firstWhere((t) => t.toAirport && !t.done);
    expect(trip.allBoxes, isNotEmpty);
    final boxes = trip.boxes().map((b) => b.label).toList();

    // At the branch, with internet.
    for (final b in boxes) {
      final r = await out.app.scan(
        trip.key,
        ScanStep.takeAtBranch,
        '$server/t/${b.substring(0, b.lastIndexOf('-'))}?b=${b.split('-').last}',
      );
      expect(r.mark, anyOf(ScanMark.ok, ScanMark.already), reason: r.text);
    }
    expect((await out.app.scan(trip.key, ScanStep.takeAtBranch, boxes.first)).mark, ScanMark.already);
    expect(
      (await out.app.scan(trip.key, ScanStep.takeAtBranch, 'ZZZ-99999-1')).title,
      'STOP: not in this trip',
    );

    // At the airport, without internet: all boxes, the waybill and a report.
    out.net.on = false;
    for (final b in boxes) {
      expect(
        (await out.app.scan(trip.key, ScanStep.giveAtAirport, b)).mark,
        anyOf(ScanMark.later, ScanMark.already),
      );
    }
    final waybill = await out.app.outbox!.add({
      'type': 'waybill',
      'tripId': trip.id,
      'trip': trip.code,
      'number': '071-12345675',
      'photos': [newPhoto()],
    });
    final late = await out.app.outbox!.add({
      'type': 'report',
      'kind': 'LATE',
      'tripId': trip.id,
      'trip': trip.code,
      'note': 'The road is closed.',
      'photos': [newPhoto()],
    });
    expect([waybill, late], everyElement(isA<SentLater>()));
    out.net.on = true;
    await out.app.refresh();
    expect(out.app.outbox!.problems, isEmpty);
    expect(out.app.waitingCount, 0);
    final sent = out.app.trips.firstWhere((t) => t.key == trip.key);
    expect(sent.done, true); // all boxes with the airline: the batch is "At airport" by itself
    expect(sent.waybill, '071-12345675');
    expect(sent.hasWaybillPhoto, true);

    // The branch sees it.
    final managers = {'Bole': '0911000010', 'Piassa': '0911000013', 'Merkato': '0911000015'};
    final branch = trip.from['branch'] as String;
    final boss = await manager(managers.entries.firstWhere((m) => branch.contains(m.key)).value);
    final alerts = ((await boss.get('/alerts'))['alerts'] as List).cast<Json>();
    expect(alerts.map((a) => a['title']), contains('The driver of batch ${trip.code} is late'));
  });

  test('from the airport: take, a broken box, a lost box, and give to the right branch', () async {
    final d = await driver('0911000061');
    final trip = d.app.trips.firstWhere(
      (t) => !t.toAirport && t.boxes().any((b) => !b.done(ScanStep.giveAtBranch)),
    );
    final boxes = trip.boxes().where((b) => !b.done(ScanStep.giveAtBranch)).toList();
    final broken = await d.app.outbox!.add({
      'type': 'damage',
      'tripId': trip.id,
      'trip': trip.code,
      'box': boxes.first.label,
      'note': 'One side is open.',
      'photos': [newPhoto()],
    });
    expect(broken, isA<SentOk>(), reason: broken is SentNo ? broken.error : '');
    final lost = await d.app.outbox!.add({
      'type': 'report',
      'kind': 'LOST',
      'tripId': trip.id,
      'trip': trip.code,
      'box': boxes.last.label,
      'note': 'Not with the others.',
      'photos': <String>[],
    });
    expect(lost, isA<SentOk>(), reason: lost is SentNo ? lost.error : '');
    for (final b in boxes) {
      final take = await d.app.scan(trip.key, ScanStep.takeAtAirport, b.label);
      expect(take.mark, anyOf(ScanMark.ok, ScanMark.already), reason: take.text);
      final stop = trip.stops.firstWhere((s) => s.id == b.toBranchId);
      final give = await d.app.scan(trip.key, ScanStep.giveAtBranch, b.label, stop: stop);
      expect(give.mark, ScanMark.ok, reason: give.text);
    }
    await d.app.refresh();
    final now = d.app.trip(trip.key)!;
    expect(now.count(ScanStep.giveAtBranch), now.boxes().length);
  });

  test('wrong password, not a driver, and log out', () async {
    final app = AppState(
      store: Store(Directory.systemTemp.createTempSync('live')),
      secrets: MemorySecrets(),
      api: Api(server: server),
    );
    await app.start();
    expect(app.stage, Stage.server);
    await app.setServer(server);
    await expectLater(
      app.login('0911000060', 'wrong'),
      throwsA(isA<ApiError>().having((e) => e.status, 'status', 401)),
    );
    await expectLater(
      app.login('0911000011', 'demo1234'),
      throwsA(isA<ApiError>().having((e) => e.status, 'status', 403)),
    );
    await app.login('0911000060', 'demo1234');
    final token = app.api.token;
    await app.logout();
    app.api.token = token;
    await expectLater(app.api.get('/trips'), throwsA(isA<ApiError>().having((e) => e.status, 'status', 401)));
  });
}
