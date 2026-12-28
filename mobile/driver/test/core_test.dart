import 'dart:async';
import 'dart:io';

import 'package:cargoms_driver/core/api.dart';
import 'package:cargoms_driver/core/app_state.dart';
import 'package:cargoms_driver/core/models.dart';
import 'package:cargoms_driver/core/outbox.dart';
import 'package:cargoms_driver/core/pin.dart';
import 'package:cargoms_driver/core/sticker.dart';
import 'package:cargoms_driver/core/store.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'fake_server.dart';

void main() {
  group('stickers', () {
    for (final (text, code, box) in [
      ('https://cargo.test/t/ADD-48213?b=2', 'ADD-48213', 2),
      ('HTTPS://CARGO.TEST/T/ADD-48213?B=2', 'ADD-48213', 2),
      ('https://cargo.test/t/ADD-482130', 'ADD-482130', null),
      ('ADD-48213', 'ADD-48213', null),
      ('ADD-48213-2', 'ADD-48213', 2),
      ('add48213/2', 'ADD-48213', 2),
      (' add 48213 ', 'ADD-48213', null),
      ('ADD–48213–12', 'ADD-48213', 12),
    ]) {
      test('reads "$text"', () => expect(readSticker(text), (code: code, box: box)));
    }
    for (final text in [
      '',
      'hello',
      'https://other.test/x',
      '12345',
      'ADD-1',
      'WIFI:S:home;',
      'https://a.test/t/ADD-48213x?b=%zz',
    ]) {
      test('does not break on "$text"', () => expect(() => readSticker(text), returnsNormally));
    }
    test('other codes are not ours', () => expect(readSticker('WIFI:S:home;'), null));
  });

  test('server address', () {
    expect(AppState.cleanServer('cargo.example.com'), 'https://cargo.example.com');
    expect(AppState.cleanServer(' https://cargo.example.com/login '), 'https://cargo.example.com');
    expect(AppState.cleanServer('http://cargo.example.com', allowHttp: false), null);
    expect(AppState.cleanServer('http://10.0.0.5:3100', allowHttp: true), 'http://10.0.0.5:3100');
    expect(AppState.cleanServer('my company'), null);
  });

  group('PIN', () {
    test('easy PINs', () {
      for (final p in ['0000', '7777', '1234', '4321', '6789', '7890']) {
        expect(Pin.tooEasy(p), true, reason: p);
      }
      expect(Pin.tooEasy('2580'), false);
    });

    test('5 tries, also when the app is closed between them', () async {
      final secrets = MemorySecrets();
      await Pin(secrets).save('2580');
      expect(secrets.all.values.any((v) => v.contains('2580')), false);
      for (final left in [4, 3, 2]) {
        expect(await Pin(secrets).check('1111'), left);
      }
      expect(await Pin(secrets).check('2580'), null); // right: counting starts again
      for (final left in [4, 3, 2, 1, 0]) {
        expect(await Pin(secrets).check('1111'), left);
      }
      expect(await Pin(secrets).check('2580'), 0); // too late
    });
  });

  group('login', () {
    test('password, new PIN, home; then only the PIN', () async {
      final k = Kit();
      k.server.trips = [tripOut()];
      await k.app.start();
      expect(k.app.stage, Stage.login);
      await expectLater(k.app.login('0911', 'wrong'), throwsA(isA<ApiError>()));
      await k.app.login('0911', 'right');
      expect(k.server.bodies['POST /auth/login']!.last['app'], 'driver');
      expect(k.app.stage, Stage.newPin);
      await k.app.savePin('2580');
      expect(k.app.stage, Stage.home);
      await k.app.refresh();

      k.server.internet = false;
      final again = k.reopen();
      await again.app.start();
      expect(again.app.stage, Stage.pin);
      expect(again.app.company.name, 'Blue Nile Cargo');
      expect(await again.app.openWithPin('1111'), 4);
      expect(await again.app.openWithPin('2580'), null);
      expect(again.app.trips.single.code, 'B-OUT1'); // without internet
    });

    test('closed before the PIN was chosen: the app asks for a new PIN', () async {
      final k = Kit();
      await k.app.start();
      await k.app.login('0911', 'right');
      final again = k.reopen();
      await again.app.start();
      expect(again.app.stage, Stage.newPin);
    });

    test('step 2 with a code', () async {
      final k = Kit();
      k.server.answers['POST /auth/login'] = (_) =>
          FakeServer.json({'ok': true, 'step': 'code', 'ticket': 't1'});
      k.server.answers['POST /auth/login/code'] = (_) => FakeServer.json({'ok': true, 'token': 'token-u1'});
      await k.app.start();
      expect(await k.app.login('0911', 'right'), 't1');
      await k.app.loginCode('t1', '123456');
      expect(k.server.bodies['POST /auth/login/code']!.single, {
        'ticket': 't1',
        'code': '123456',
        'app': 'driver',
      });
      expect(k.app.stage, Stage.newPin);
    });

    test('5 wrong PINs end the login, but not the scans', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.internet = false;
      await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      k.app.lock();
      for (var i = 0; i < 5; i++) {
        await k.app.openWithPin('1111');
      }
      expect(k.app.stage, Stage.login);
      expect(k.secrets.all, isEmpty);
      k.server.internet = true;
      await k.app.login('0911', 'right');
      await k.app.savePin('2580');
      await k.app.refresh();
      expect(k.app.waitingCount, 0);
      expect(k.server.count('POST /scan/many'), 1);
    });

    test('a login that ended: log in again, scans stay', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.loginOk = false;
      final r = await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      expect(r.mark, ScanMark.later);
      await k.app.refresh();
      expect(k.app.stage, Stage.login);
      expect(k.app.loginNote, contains('safe on this phone'));
      expect(k.app.waitingCount, 1);
    });

    test('another driver on the same phone does not send my scans', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.internet = false;
      await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      await k.app.logout();
      k.server
        ..internet = true
        ..userId = 'u2'
        ..trips = [];
      await k.app.login('0922', 'right');
      await k.app.savePin('2580');
      await k.app.refresh();
      expect(k.app.waitingCount, 0);
      expect(k.app.trips, isEmpty);
      expect(k.server.count('POST /scan/many'), 0);
      await k.app.logout();
      k.server.userId = 'u1';
      await k.app.login('0911', 'right');
      await k.app.savePin('2580');
      await k.app.refresh();
      expect(k.server.count('POST /scan/many'), 1);
    });

    test('the app is turned off and on again on the website', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.features['driver_app'] = false;
      final r = await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      expect(r.mark, ScanMark.later);
      await k.app.refresh();
      expect(k.app.stage, Stage.off);
      expect(k.app.waitingCount, 1);
      k.server.features['driver_app'] = true;
      await k.app.refresh();
      expect(k.app.stage, Stage.home);
      expect(k.app.waitingCount, 0);
    });
  });

  group('scan', () {
    late Kit k;
    setUp(() async {
      k = Kit()..server.trips = [tripOut(), tripIn()];
      await k.home();
    });

    test('a good scan is sent and counted', () async {
      final r = await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'https://cargo.test/t/ADD-10001?b=2');
      expect((r.mark, r.title), (ScanMark.ok, 'ADD-10001-2'));
      final sent = k.server.bodies['POST /scan/many']!.single;
      expect(sent['phoneTime'], endsWith('Z'));
      final scan = (sent['scans'] as List).single as Json;
      expect((scan['text'], scan['step']), ('ADD-10001-2', 'BRANCH_OUT'));
      expect(k.app.trip('OUT1:OUT')!.count(ScanStep.takeAtBranch), 1);
      expect((await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-2')).mark, ScanMark.already);
      expect(k.server.count('POST /scan/many'), 1);
    });

    test('wrong boxes are stopped on the phone', () async {
      Future<ScanResult> scan(String trip, String text, {Stop? stop}) => k.app.scan(
        trip,
        trip.endsWith('OUT') ? ScanStep.takeAtBranch : ScanStep.giveAtBranch,
        text,
        stop: stop,
      );
      expect((await scan('OUT1:OUT', 'hello')).title, 'Not a box code');
      expect((await scan('OUT1:OUT', 'ADD-99999-1')).title, 'STOP: not in this trip');
      expect((await scan('OUT1:OUT', 'ADD-20001-1')).text, contains('other trip: B-IN1'));
      expect((await scan('OUT1:OUT', 'ADD-10001')).title, 'Which box?');
      expect((await scan('OUT1:OUT', 'ADD-10001-9')).mark, ScanMark.no);
      final stops = k.app.trip('IN1:IN')!.stops;
      final wrong = await scan('IN1:IN', 'ADD-20001-1', stop: stops[1]);
      expect(wrong.title, 'STOP: wrong branch');
      expect(wrong.text, contains('Dire Dawa Center'));
      expect(k.server.count('POST /scan/many'), 0);
    });

    test('an old sticker of a trip back, and an item with one box without its number', () async {
      final r = await k.app.scan('IN1:IN', ScanStep.takeAtAirport, 'JIJ-77777');
      expect((r.mark, r.title), (ScanMark.ok, 'ADD-20002-1'));
    });

    test('a box that was added a moment ago: the app asks for the new list', () async {
      k.server.trips = [
        tripOut(boxes: [box('ADD-55555', 1)]),
      ];
      expect((await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-55555-1')).mark, ScanMark.ok);
    });

    test('the server says no', () async {
      k.server.answers['POST /scan/many'] = (b) => FakeServer.json({
        'answers': [
          {'id': b['scans'][0]['id'], 'ok': false, 'retry': false, 'error': 'STOP: ADD-10001 is cancelled.'},
        ],
      });
      final r = await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      expect((r.mark, r.text), (ScanMark.no, 'STOP: ADD-10001 is cancelled.'));
      expect(k.app.waitingCount, 0);
      expect(k.app.problemCount, 0); // the driver saw it already
      expect(k.app.trip('OUT1:OUT')!.count(ScanStep.takeAtBranch), 0);
    });
  });

  group('without internet', () {
    test('scans stay after the app is closed, and are sent once', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.internet = false;
      for (final b in ['ADD-10001-1', 'ADD-10001-2']) {
        expect((await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, b)).mark, ScanMark.later);
      }
      expect(k.app.online, false);
      expect(k.app.trip('OUT1:OUT')!.count(ScanStep.takeAtBranch), 2);

      final again = k.reopen();
      await again.app.start();
      await again.app.openWithPin('2580');
      expect(again.app.waitingCount, 2);
      expect(again.app.trip('OUT1:OUT')!.count(ScanStep.takeAtBranch), 2);
      k.server.internet = true;
      await again.app.refresh();
      expect(again.app.waitingCount, 0);
      expect(k.server.bodies['POST /scan/many']!.single['scans'], hasLength(2));
      await again.app.refresh();
      expect(k.server.count('POST /scan/many'), 1);
    });

    test('a no that comes later is shown until it is read', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.internet = false;
      await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      k.server
        ..internet = true
        ..answers['POST /scan/many'] = (b) => FakeServer.json({
          'answers': [
            {'id': b['scans'][0]['id'], 'ok': false, 'retry': false, 'error': 'STOP: cancelled.'},
          ],
        });
      await k.app.refresh();
      expect(k.app.waitingCount, 0);
      expect(k.reopen().app.stage, Stage.loading);
      expect(k.app.outbox!.problems.single['error'], 'STOP: cancelled.');
      k.app.outbox!.clearProblem(k.app.outbox!.problems.single);
      expect(k.app.problemCount, 0);
    });

    test('"try again" keeps the scan', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.answers['POST /scan/many'] = (b) => FakeServer.json({
        'answers': [
          {'id': b['scans'][0]['id'], 'ok': false, 'retry': true, 'error': 'Busy.'},
        ],
      });
      expect((await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1')).mark, ScanMark.later);
      expect(k.app.waitingCount, 1);
      k.server.answers.clear();
      await k.app.refresh();
      expect(k.app.waitingCount, 0);
    });

    test('more than 100 scans go in parts', () async {
      final k = Kit();
      k.server.trips = [
        tripOut(boxes: [for (var i = 1; i <= 130; i++) box('ADD-${10000 + i}', 1)]),
      ];
      await k.home();
      k.server.internet = false;
      for (var i = 1; i <= 130; i++) {
        k.app.outbox!.waiting.add({
          'id': 'id-$i',
          'at': DateTime.now().toUtc().toIso8601String(),
          'type': 'scan',
          'text': 'ADD-${10000 + i}-1',
          'step': 'BRANCH_OUT',
          'tripId': 'OUT1',
          'trip': 'B',
        });
      }
      k.server.internet = true;
      await k.app.refresh();
      expect([for (final b in k.server.bodies['POST /scan/many']!) (b['scans'] as List).length], [100, 30]);
      expect(k.app.trip('OUT1:OUT')!.count(ScanStep.takeAtBranch), 130);
    });

    test('a photo is sent only once, and the form keeps its key', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      final photo = k.photo();
      var first = true;
      k.server.answers['POST /trips/OUT1/report'] = (_) {
        if (!first) return FakeServer.json({'ok': true});
        first = false;
        return FakeServer.error(503, 'Busy.');
      };
      final item = {
        'type': 'report',
        'kind': 'LATE',
        'tripId': 'OUT1',
        'trip': 'B',
        'note': 'Road closed',
        'photos': [photo.path],
      };
      expect(await k.app.outbox!.add(item), isA<SentLater>());
      await k.app.refresh();
      expect(k.app.waitingCount, 0);
      expect(k.server.count('POST /uploads'), 1);
      final keys = k.server.formKeys.whereType<String>().toList();
      expect(keys, hasLength(2));
      expect(keys.toSet(), hasLength(1));
      expect(k.server.bodies['POST /trips/OUT1/report']!.last['photos'], hasLength(1));
      expect(photo.existsSync(), false);
    });

    test('a broken box needs the number of the item first', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      final sent = await k.app.outbox!.add({
        'type': 'damage',
        'tripId': 'OUT1',
        'trip': 'B',
        'box': 'ADD-10001-1',
        'note': 'Wet',
        'photos': [k.photo().path],
      });
      expect(sent, isA<SentOk>());
      final b = k.server.bodies['POST /damage']!.single;
      expect((b['shipmentId'], b['note']), ('s1', 'Wet'));
      expect(b['boxNumbers'], [1]);
      expect((b['photos'] as List).single, contains('/damage/'));
    });
  });

  test('a hotel Wi-Fi page is not an answer of CargoMS', () async {
    final k = Kit()..server.trips = [tripOut()];
    await k.home();
    k.server.answers['POST /scan/many'] = (_) => FakeServer.json('<html>Log in to Wi-Fi</html>');
    expect((await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1')).mark, ScanMark.later);
    expect(k.app.waitingCount, 1);
  });

  test('a new alert rings once', () async {
    final k = Kit();
    final rang = <String>[];
    k.app.onNewAlert = (a) => rang.addAll(a.map((x) => x.title));
    k.server.alerts = [
      {
        'id': 'a1',
        'type': 'trip',
        'title': 'New trip: B1',
        'body': '',
        'level': 'info',
        'read': false,
        'createdAt': '2026-12-27T08:00:00Z',
      },
      {
        'id': 'a2',
        'type': 'other',
        'title': 'Not for drivers',
        'read': false,
        'createdAt': '2026-12-27T08:00:00Z',
      },
    ];
    await k.home();
    await k.app.refresh();
    expect(rang, ['New trip: B1']);
    expect(k.app.unread, 1);
    await k.app.readAlerts();
    expect(k.app.unread, 0);
  });

  test('the phone turned off while saving: the copy from before is used', () {
    final s = Store(Directory.systemTemp.createTempSync('store'));
    s.write('x.json', {'n': 1});
    s.write('x.json', {'n': 2});
    s.file('x.json').writeAsStringSync('{"n":');
    expect(s.read('x.json'), {'n': 1});
  });

  test('a photo that came after Android closed the app goes in its form', () async {
    final k = Kit()..server.trips = [tripOut()];
    await k.home();
    k.app.saveDraft('late|OUT1:OUT', {'note': 'Road', 'box': null, 'photos': <String>[], 'camera': true});
    await k.app.rescuePhotos([k.photo().path]);
    expect(k.app.draft('late|OUT1:OUT')['photos'], hasLength(1));
    expect(k.app.draft('late|OUT1:OUT')['camera'], null);
  });

  group('things that go wrong', () {
    test('no free space on the phone: the scan is not called saved', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.internet = false;
      final block = Directory('${k.dir.path}/outbox_u1.json.new')..createSync();
      final r = await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      expect(r.mark, ScanMark.no);
      expect(r.text, contains('no free space'));
      expect(k.app.waitingCount, 0);
      block.deleteSync();
      expect((await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1')).mark, ScanMark.later);
    });

    test('a slow answer for the old login does not end the new login', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      final slow = Completer<http.Response>();
      k.server.answers['GET /trips'] = (_) => slow.future;
      final old = k.app.refresh();
      await Future<void>.delayed(const Duration(milliseconds: 20));
      await k.app.logout();
      k.server
        ..answers.clear()
        ..userId = 'u2'
        ..trips = [tripOut(id: 'OUT2')];
      await k.app.login('0922', 'right');
      await k.app.savePin('2580');
      await k.app.refresh(); // does not wait for the old one
      expect(k.app.trips.single.code, 'B-OUT2');
      slow.complete(FakeServer.error(401, 'Please log in again.'));
      await old;
      expect(k.app.stage, Stage.home);
      expect(k.app.trips.single.code, 'B-OUT2');
    });

    test('the server has a problem: the driver sees why, and the old list stays', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.answers['GET /trips'] = (_) =>
          FakeServer.error(500, 'Something went wrong. Please try again.');
      await k.app.refresh();
      expect(k.app.trouble, 'Something went wrong. Please try again.');
      k.server.answers['GET /trips'] = (_) => FakeServer.json({'trips': 'what?'});
      await k.app.refresh(); // never throws
      expect(k.app.trouble, contains('strange answer'));
      expect(k.app.trips, hasLength(1));
      k.server.answers.clear();
      await k.app.refresh();
      expect(k.app.trouble, null);
    });

    test('one form that cannot be sent does not stop the others', () async {
      final k = Kit()..server.trips = [tripOut()];
      await k.home();
      k.server.internet = false;
      const short = Duration(milliseconds: 50);
      Json form(String type) => {
        'type': type,
        'kind': 'LATE',
        'tripId': 'OUT1',
        'trip': 'B-OUT1',
        'box': 'ADD-10001-1',
        'note': 'Road closed',
        'photos': <String>[],
      };
      await k.app.outbox!.add(form('damage'), patience: short);
      await k.app.outbox!.add(form('report'), patience: short);
      k.server.internet = true;
      k.server.answers['GET /damage/item'] = (_) => FakeServer.json({'strange': true});
      await k.app.refresh();
      expect(k.server.count('POST /trips/OUT1/report'), 1);
      expect(k.app.outbox!.waiting.single['type'], 'damage'); // it waits for the next time
    });

    test('an alert that comes at the moment of reading still rings', () async {
      Json alert(String id) => {
        'id': id,
        'type': 'trip',
        'title': 'New trip',
        'level': 'info',
        'read': false,
        'createdAt': '2026-12-27T06:00:00.000Z',
      };
      final k = Kit();
      final rang = <String>[];
      k.app.onNewAlert = (a) => rang.addAll(a.map((x) => x.id));
      k.server.alerts = [alert('a1')];
      await k.home();
      k.server.alerts = [alert('a2'), alert('a1')];
      await k.app.readAlerts();
      expect(rang, ['a1', 'a2']);
    });
  });

  group('slow internet', () {
    Json waybill(String number, {List<String> photos = const [], String trip = 'OUT1'}) => {
      'type': 'waybill',
      'tripId': trip,
      'trip': 'B-$trip',
      'number': number,
      'photos': photos,
    };
    const late = {
      'type': 'report',
      'kind': 'LATE',
      'tripId': 'OUT1',
      'trip': 'B',
      'note': 'late',
      'photos': <String>[],
    };

    test('one after the other, very fast: each one is sent at once', () async {
      final k = await (Kit()..server.trips = [tripOut()]).home();
      for (var i = 0; i < 20; i++) {
        final scan = {
          'type': 'scan',
          'text': 'ADD-10001-1',
          'step': 'BRANCH_OUT',
          'tripId': 'OUT1',
          'trip': 'B',
        };
        expect(await k.app.outbox!.add(scan), isA<SentOk>(), reason: 'scan $i');
        expect(await k.app.outbox!.add(late), isA<SentOk>(), reason: 'form $i');
      }
    });

    test('a slow photo does not stop the scans or the list of trips', () async {
      final k = await (Kit()..server.trips = [tripOut()]).home();
      final photo = Completer<http.Response>();
      k.server.answers['POST /uploads'] = (_) => photo.future;
      final sent = k.app.outbox!.add(waybill('071-1', photos: [k.photo().path]));
      await Future<void>.delayed(const Duration(milliseconds: 50));
      final r = await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      expect((r.mark, k.app.online), (ScanMark.ok, true));
      // The branch adds a box now.
      k.server.trips = [
        tripOut(boxes: [box('ADD-10009', 1)]),
      ];
      final fresh = await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10009-1');
      expect(fresh.mark, ScanMark.ok);
      photo.complete(FakeServer.json({'url': '/a.jpg'}));
      expect(await sent, isA<SentOk>());
    });

    test('a photo that is too heavy does not stop the other forms', () async {
      final k = await Kit().home();
      k.server.answers['POST /uploads'] = (_) => throw TimeoutException('slow');
      final heavy = k.app.outbox!.add(waybill('071-1', photos: [k.photo().path], trip: 'T1'));
      expect(await k.app.outbox!.add(late), isA<SentOk>());
      expect(((await heavy) as SentLater).offline, false);
      expect(k.app.outbox!.waiting.single['number'], '071-1');
    });

    test('two waybills of one trip: the newer one never goes before the older one', () async {
      final k = await Kit().home();
      k.server.answers['POST /uploads'] = (_) => throw TimeoutException('slow');
      final first = k.app.outbox!.add(waybill('071-1', photos: [k.photo().path]));
      final second = k.app.outbox!.add(waybill('071-2'));
      await first;
      await second;
      expect(k.server.count('POST /trips/OUT1/waybill'), 0);
      k.server.answers.clear();
      await k.app.outbox!.send();
      expect(
        [for (final b in k.server.bodies['POST /trips/OUT1/waybill']!) b['awbNumber']],
        ['071-1', '071-2'],
      );
    });

    test('scanning is turned off on the website: the forms still go', () async {
      final k = await (Kit()..server.trips = [tripOut()]).home();
      k.server.internet = false;
      await k.app.scan('OUT1:OUT', ScanStep.takeAtBranch, 'ADD-10001-1');
      await k.app.outbox!.add(waybill('071-1'));
      k.server.internet = true;
      k.server.answers['POST /scan/many'] = (_) => FakeServer.error(403, 'This feature is turned off.');
      await k.app.refresh();
      expect(k.server.count('POST /trips/OUT1/waybill'), 1);
      expect(k.app.outbox!.waiting.single['type'], 'scan');
    });

    test('a saved waybill is seen at once, also when an older list comes after it', () async {
      final k = await (Kit()..server.trips = [tripOut()]).home();
      final list = Completer<http.Response>();
      var asked = 0;
      k.server.answers['GET /trips'] = (_) => asked++ == 0
          ? list.future
          : FakeServer.json({
              'trips': [
                {...tripOut(), 'awbNumber': '071-1'},
              ],
            });
      final refresh = k.app.refresh();
      await Future<void>.delayed(const Duration(milliseconds: 50));
      expect(await k.app.outbox!.add(waybill('071-1')), isA<SentOk>());
      expect(k.app.trip('OUT1:OUT')!.waybill, '071-1');
      list.complete(
        FakeServer.json({
          'trips': [tripOut()],
        }),
      );
      await refresh;
      expect((k.app.trip('OUT1:OUT')!.waybill, asked), ('071-1', 2));
    });

    test('a broken box report was saved, but the answer was lost: it is not called "not saved"', () async {
      final k = await Kit().home();
      final post = <Object?>[];
      k.server.answers['POST /damage'] = (body) {
        post.add(body);
        if (post.length == 1) throw const SocketException('lost');
        return FakeServer.json({'ok': true});
      };
      await k.app.outbox!.add({...late, 'type': 'damage', 'box': 'ADD-10001-1'});
      // The receiver took the item in the meantime.
      k.server.answers['GET /damage/item'] = (_) => FakeServer.error(400, 'This item is picked up.');
      await k.app.outbox!.send();
      expect(k.app.outbox!.problems, isEmpty);
      expect(k.app.outbox!.waiting, isEmpty);
      expect(post[1], post[0]);
    });
  });

  test('a photo that is on its way after log out never goes with the login of the next driver', () async {
    final k = await Kit().home();
    final photo = Completer<http.Response>();
    k.server.answers['POST /uploads'] = (_) => photo.future;
    final sent = k.app.outbox!.add({
      ...{'type': 'waybill', 'tripId': 'OUT1', 'trip': 'B', 'number': '071-1'},
      'photos': [k.photo().path],
    });
    await Future<void>.delayed(const Duration(milliseconds: 50));
    await k.app.logout();
    k.app.api.token = 'token-u2'; // the next driver just typed the password
    photo.complete(FakeServer.json({'url': '/a.jpg'}));
    expect(await sent, isA<SentLater>());
    expect(k.server.count('POST /trips/OUT1/waybill'), 0);
  });

  test('a web address that sends people on to another one: the last one is kept', () async {
    final end = await HttpServer.bind('127.0.0.1', 0);
    final start = await HttpServer.bind('127.0.0.1', 0);
    end.listen((r) {
      r.response
        ..write('{"branding": {"name": "Blue Nile Cargo"}}')
        ..close();
    });
    start.listen((r) => r.response.redirect(Uri.parse('http://127.0.0.1:${end.port}${r.uri.path}')));
    final k = Kit();
    final app = AppState(
      store: k.app.store,
      secrets: k.secrets,
      api: Api(server: ''),
    );
    await app.setServer('http://127.0.0.1:${start.port}');
    expect(app.api.server, 'http://127.0.0.1:${end.port}');
    expect(app.lastServer, 'http://127.0.0.1:${end.port}');
    await end.close(force: true);
    await start.close(force: true);
  });
}
