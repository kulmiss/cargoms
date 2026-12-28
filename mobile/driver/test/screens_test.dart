import 'dart:async';

import 'package:cargoms_driver/app.dart';
import 'package:cargoms_driver/core/api.dart';
import 'package:cargoms_driver/core/app_state.dart';
import 'package:cargoms_driver/core/models.dart';
import 'package:cargoms_driver/core/phone.dart';
import 'package:cargoms_driver/screens/home.dart';
import 'package:cargoms_driver/screens/widgets.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'fake_server.dart';

void main() {
  late FakePhone pretend;
  setUp(() => phone = pretend = FakePhone());

  /// [real] work (files, waiting for the pretend server) runs outside the test clock.
  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 9; i++) {
      await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 25)));
      await t.pump(const Duration(milliseconds: 400));
    }
  }

  /// Scrolls to it like a person, then taps.
  Future<void> tap(WidgetTester t, Finder f) async {
    bool here() {
      try {
        return f.evaluate().isNotEmpty;
      } on StateError {
        return false; // "the first one" of nothing
      }
    }

    if (!here()) {
      final list = find.byType(ListView).last;
      await t.drag(list, const Offset(0, 9000)); // to the top
      for (var i = 0; i < 60 && !here(); i++) {
        await t.pump(const Duration(milliseconds: 100));
        await t.drag(list, const Offset(0, -150));
      }
      await t.pump(const Duration(milliseconds: 400));
    }
    await t.ensureVisible(f);
    await t.pump(const Duration(milliseconds: 300));
    await t.runAsync(() => t.tap(f));
    await settle(t);
  }

  Future<void> pin(WidgetTester t, String digits) async {
    for (final d in digits.split('')) {
      await tap(t, find.widgetWithText(TextButton, d));
    }
    await settle(t);
  }

  /// A small cheap phone.
  void small(WidgetTester t, {double letters = 1, Size size = const Size(320, 568)}) {
    t.view
      ..physicalSize = size
      ..devicePixelRatio = 1;
    t.platformDispatcher.textScaleFactorTestValue = letters;
    addTearDown(() {
      t.view.reset();
      t.platformDispatcher.clearTextScaleFactorTestValue();
    });
  }

  Future<Kit> openHome(WidgetTester t, {List<Map<String, dynamic>>? trips}) async {
    final k = Kit()..server.trips = trips ?? [tripOut(), tripIn()];
    await t.runAsync(k.home);
    await t.pumpWidget(DriverApp(k.app));
    await settle(t);
    return k;
  }

  /// Stops the timer of the app.
  Future<void> close(WidgetTester t) => t.pumpWidget(const SizedBox());

  testWidgets('the whole way: log in, choose a PIN, scan, add the waybill', (t) async {
    small(t, size: const Size(360, 720));
    final k = Kit()..server.trips = [tripOut()];
    await t.pumpWidget(DriverApp(k.app));
    await t.runAsync(k.app.start);
    await settle(t);
    expect(find.text('Blue Nile Cargo'), findsOneWidget);

    await tap(t, find.widgetWithText(FilledButton, 'Log in'));
    expect(find.text('Please type your phone number.'), findsOneWidget);
    await t.enterText(find.byType(TextField).at(0), '0911000060');
    await t.enterText(find.byType(TextField).at(1), 'bad');
    await tap(t, find.widgetWithText(FilledButton, 'Log in'));
    expect(find.text('Wrong phone number or password.'), findsOneWidget);
    await t.enterText(find.byType(TextField).at(1), 'right');
    await tap(t, find.widgetWithText(FilledButton, 'Log in'));

    await pin(t, '1234');
    expect(find.textContaining('too easy'), findsOneWidget);
    await pin(t, '2580');
    await pin(t, '2581');
    expect(find.textContaining('not the same'), findsOneWidget);
    await pin(t, '2580');
    await pin(t, '2580');
    expect(find.text('My trips'), findsOneWidget);

    await tap(t, find.byType(TripCard));
    await tap(t, find.byTooltip('Call Addis Ababa Bole'));
    expect(pretend.called, '+251911000010');
    await tap(t, find.text('Scan boxes').first);
    pretend.see('https://cargo.test/t/ADD-10001?b=1');
    pretend.see('https://cargo.test/t/ADD-10001?b=1'); // the camera sees it many times
    await settle(t);
    expect(find.text('Saved it.'), findsOneWidget);
    expect(find.text('Still missing (2)'), findsOneWidget);
    pretend.see('https://cargo.test/t/ADD-99999?b=1');
    await settle(t);
    expect(find.text('STOP: not in this trip'), findsOneWidget);
    await tap(t, find.text('Type the code'));
    await t.enterText(find.byType(TextField), 'add 10001-2');
    await tap(t, find.text('Save this box'));
    pretend.see('ADD-10002');
    await settle(t);
    await tap(t, find.text('All boxes are scanned. Finish'));
    expect(k.server.count('POST /scan/many'), 3);

    pretend.photo = k.photo().path;
    await tap(t, find.text('Add the air waybill'));
    await tap(t, find.text('Save'));
    expect(find.text('Please type the waybill number.'), findsOneWidget);
    await t.enterText(find.byType(TextField).first, '071-12345675');
    await tap(t, find.text('Take a photo of the paper'));
    await tap(t, find.text('Save'));
    final sent = k.server.bodies['POST /trips/OUT1/waybill']!.single;
    expect(sent['awbNumber'], '071-12345675');
    expect(sent['awbPhotoUrl'], contains('/proof/'));
    expect(sent.containsKey('flightNumber'), false); // not changed, so a newer number of the branch stays
    await close(t);
  });

  testWidgets('without internet: scan, report a late trip, then all is sent', (t) async {
    final k = await openHome(t, trips: [tripOut()]);
    k.server.internet = false;
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Scan boxes').first);
    pretend.see('ADD-10002-1');
    await settle(t);
    expect(find.textContaining('Saved on this phone'), findsOneWidget);
    await tap(t, find.byType(BackButton));
    await tap(t, find.text('Report a problem'));
    await tap(t, find.text('I am late'));
    await tap(t, find.text('Send to the branch'));
    expect(find.text('Please write what happened.'), findsOneWidget);
    await t.enterText(find.byType(TextField), 'The road is closed.');
    await tap(t, find.text('Send to the branch'));
    await tap(t, find.byType(BackButton));
    expect(find.textContaining('No internet. You can still scan'), findsOneWidget);
    await tap(t, find.textContaining('2 not sent yet'));
    expect(find.text('Box ADD-10002-1: taken at the branch'), findsOneWidget);
    k.server.internet = true;
    await tap(t, find.text('Send now'));
    expect(find.text('Everything else is sent.'), findsOneWidget);
    expect(k.server.bodies['POST /trips/OUT1/report']!.single['kind'], 'LATE');
    await close(t);
  });

  testWidgets('a broken box needs a box, a text and a photo; a "no" can be put right', (t) async {
    final k = await openHome(t, trips: [tripOut()]);
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Report a problem'));
    await tap(t, find.text('Broken box'));
    await tap(t, find.text('Send to the branch'));
    expect(find.text('Please choose the box.'), findsOneWidget);
    await tap(t, find.text('Scan the box'));
    pretend.see('ADD-10001-2');
    await settle(t);
    expect(find.text('ADD-10001-2'), findsOneWidget);
    await t.enterText(find.byType(TextField), 'One side is open.');
    await tap(t, find.text('Send to the branch'));
    expect(find.text('Please take a photo of the broken box.'), findsOneWidget);
    pretend.photo = k.photo().path;
    await tap(t, find.text('Take a photo'));
    k.server.answers['POST /damage'] = (_) => FakeServer.error(400, 'This box is not in the shipment.');
    await tap(t, find.text('Send to the branch'));
    expect(find.text('This box is not in the shipment.'), findsOneWidget);
    expect(k.app.problemCount, 0);
    k.server.answers.clear();
    await tap(t, find.text('Send to the branch'));
    expect(k.server.count('POST /damage'), 2);
    expect(find.text('Report a problem'), findsOneWidget); // back on the trip
    expect(k.app.drafts, isEmpty);
    await close(t);
  });

  testWidgets('a form that is not finished is kept', (t) async {
    final k = await openHome(t, trips: [tripOut()]);
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Report a problem'));
    await tap(t, find.text('Lost box'));
    await t.enterText(find.byType(TextField), 'Not here');
    await tap(t, find.byType(BackButton));
    await tap(t, find.byType(BackButton));
    await tap(t, find.text('You did not finish: Lost box, trip B-OUT1'));
    expect(find.text('Not here'), findsOneWidget);
    await tap(t, find.byTooltip('Delete this form'));
    await tap(t, find.text('Delete'));
    expect(k.app.drafts, isEmpty);
    await close(t);
  });

  testWidgets('features that are off on the website are not in the app', (t) async {
    final k = Kit()..server.trips = [tripOut()];
    k.server.features = {'driver_app': true, 'drivers': true, 'scan': false, 'damage': false};
    await t.runAsync(k.home);
    await t.pumpWidget(DriverApp(k.app));
    await settle(t);
    await tap(t, find.byType(TripCard));
    expect(find.text('Scan boxes'), findsNothing);
    await tap(t, find.text('Report a problem'));
    expect(find.text('Broken box'), findsNothing);
    expect(find.text('Lost box'), findsOneWidget);
    await close(t);
  });

  testWidgets('PIN again after 5 minutes away, on top of every page', (t) async {
    final k = await openHome(t);
    await tap(t, find.byType(TripCard).first);
    k.app.lock();
    await settle(t);
    expect(find.textContaining('Type your PIN'), findsOneWidget);
    await pin(t, '1111');
    expect(find.text('Wrong PIN. You can try 4 more times.'), findsOneWidget);
    await pin(t, '2580');
    expect(find.text('My trips'), findsOneWidget);
    await close(t);
  });

  testWidgets('an alert on the PIN page does not open a page without the PIN', (t) async {
    final k = await openHome(t);
    k.app.lock();
    await settle(t);
    k.app.onNewAlert!([
      TripAlert({'id': 'a1', 'title': 'New trip: B-1', 'createdAt': '2026-12-27T06:00:00.000Z'}),
    ]);
    await settle(t);
    expect(find.textContaining('New trip: B-1'), findsOneWidget);
    expect(pretend.signals, [Signal.alert]);
    expect(find.text('See'), findsNothing);
    await close(t);
  });

  testWidgets('the camera was open for a long time: the photo is still in the form', (t) async {
    final k = await openHome(t, trips: [tripOut()]);
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Report a problem'));
    await tap(t, find.text('Broken box'));
    await t.enterText(find.byType(TextField), 'One side is open.');
    final camera = Completer<String?>();
    pretend.slowPhoto = camera.future;
    await tap(t, find.text('Take a photo'));
    k.app.lock();
    await settle(t);
    await t.runAsync(() async => camera.complete(k.photo().path));
    await settle(t);
    expect(k.app.draft('broken|OUT1:OUT')['photos'], hasLength(1));
    expect(k.app.draft('broken|OUT1:OUT')['note'], 'One side is open.');
    await close(t);
  });

  testWidgets('air waybill: back from the camera without a photo leaves nothing to finish', (t) async {
    final k = await openHome(
      t,
      trips: [
        {...tripOut(), 'awbNumber': '071-12345675'},
      ],
    );
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Change waybill or flight'));
    await tap(t, find.text('Take a photo of the paper'));
    expect(k.app.drafts, isEmpty);
    await close(t);
  });

  testWidgets('air waybill: only a new photo is sent, not the old number', (t) async {
    final k = await openHome(
      t,
      trips: [
        {...tripOut(), 'awbNumber': '071-12345675'},
      ],
    );
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Change waybill or flight'));
    await tap(t, find.text('Save')); // nothing is new: the form only closes
    expect(k.server.count('POST /trips/OUT1/waybill'), 0);
    await tap(t, find.text('Change waybill or flight'));
    pretend.photo = k.photo().path;
    await tap(t, find.text('Take a photo of the paper'));
    await tap(t, find.text('Save'));
    expect(k.server.bodies['POST /trips/OUT1/waybill']!.single.keys, ['awbPhotoUrl']);
    expect(k.app.trip('OUT1:OUT')!.waybill, '071-12345675');
    await close(t);
  });

  testWidgets('while a form is on its way, nothing in it can change', (t) async {
    final k = await openHome(t, trips: [tripOut()]);
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Report a problem'));
    await tap(t, find.text('I am late'));
    pretend.photo = k.photo().path;
    await tap(t, find.text('Take a photo (you can skip this)'));
    await t.enterText(find.byType(TextField), 'The road is closed.');
    final slow = Completer<http.Response>();
    k.server.answers['POST /uploads'] = (_) => slow.future;
    await tap(t, find.text('Send to the branch'));
    await t.tap(find.byTooltip('Delete photo 1'), warnIfMissed: false);
    await settle(t);
    slow.complete(FakeServer.json({'url': '/api/v1/files/damage/1.jpg'}));
    await settle(t);
    expect(k.server.bodies['POST /trips/OUT1/report']!.single['photos'], ['/api/v1/files/damage/1.jpg']);
    expect(k.app.drafts, isEmpty);
    await close(t);
  });

  testWidgets('only the flight number, without internet; an unfinished one is kept', (t) async {
    final k = await openHome(
      t,
      trips: [
        {...tripOut(), 'flightNumber': ''},
      ],
    );
    k.server.internet = false;
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Add the air waybill'));
    await t.enterText(find.byType(TextField).last, 'et 1');
    await tap(t, find.byType(BackButton));
    await tap(t, find.byType(BackButton));
    await tap(t, find.text('You did not finish: Air waybill and flight, trip B-OUT1'));
    expect(find.text('ET 1'), findsOneWidget);
    await t.enterText(find.byType(TextField).last, 'et 108');
    await tap(t, find.text('Save'));
    expect(k.app.drafts, isEmpty);
    expect(k.app.trip('OUT1:OUT')!.flight, 'ET 108'); // seen at once
    expect(k.app.trip('OUT1:OUT')!.waybill, '');
    k.server.internet = true;
    await t.runAsync(k.app.refresh);
    await settle(t);
    expect(k.server.bodies['POST /trips/OUT1/waybill']!.single, {'flightNumber': 'ET 108'});
    await close(t);
  });

  testWidgets('from the airport: the waybill number is there to show at the airport', (t) async {
    await openHome(
      t,
      trips: [
        {...tripIn(), 'awbNumber': '071-12345675'},
      ],
    );
    await tap(t, find.byType(TripCard));
    expect(find.text('071-12345675'), findsOneWidget);
    await close(t);
  });

  testWidgets('a late "no" is seen on the scan page; a lost box can be typed after the last scan', (t) async {
    final k = await openHome(
      t,
      trips: [
        tripOut(boxes: [box('ADD-10001', 1), box('ADD-10001', 2, lost: true)]),
      ],
    );
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Scan boxes').first);
    pretend.see('ADD-10001-1');
    await settle(t);
    expect(find.text('All boxes are scanned. Finish'), findsOneWidget);
    expect(find.text('Type the code'), findsOneWidget);
    pretend.see('ZZZ-99999-1');
    await settle(t);
    expect(pretend.signals, [Signal.ok, Signal.no]); // the driver hears the difference
    await t.runAsync(() async {
      k.app.outbox!.problems.add({'id': 'x', 'type': 'scan', 'error': 'STOP'});
      await k.app.refresh();
    });
    await settle(t);
    expect(find.text('1 thing was not saved. Please look.'), findsOneWidget);
    await close(t);
  });

  // Every page on a very small phone, also with big letters. An overflow makes a test fail by itself.
  for (final letters in [1.0, 1.6]) {
    testWidgets('small phone, letters x$letters: nothing is cut off', (t) async {
      small(t, letters: letters);
      final k = Kit()
        ..server.trips = [
          tripOut(boxes: [box('ADD-10001', 1, lost: true), for (var i = 2; i < 40; i++) box('ADD-10001', i)]),
          tripIn(),
        ]
        ..server.alerts = [
          {
            'id': 'a1',
            'type': 'trip',
            'title': 'Your trip changed: B-OUT1',
            'body': 'Do not take: ADD-10001. Leave it at the branch.',
            'level': 'warn',
            'read': false,
            'createdAt': '2026-12-27T08:00:00Z',
          },
        ];
      await t.pumpWidget(DriverApp(k.app));
      k.app.changeServer();
      await settle(t);
      expect(find.text('Web address'), findsOneWidget);
      await t.runAsync(k.app.start);
      await settle(t);
      await t.runAsync(() => k.app.login('0911', 'right'));
      await settle(t);
      await t.runAsync(() => k.app.savePin('2580'));
      await settle(t);
      k.server.internet = false;
      await t.runAsync(k.app.refresh);
      await settle(t);
      expect(find.textContaining('Your trip changed'), findsOneWidget);
      t.state<ScaffoldMessengerState>(find.byType(ScaffoldMessenger).first).removeCurrentSnackBar();
      await settle(t);
      await tap(t, find.byType(TripCard).first);
      await tap(t, find.text('See all boxes'));
      await t.drag(find.byType(ListView), const Offset(0, 9000)); // to the top again
      await settle(t);
      await tap(t, find.text('Scan boxes').first);
      pretend.see('ADD-10001-3');
      await settle(t);
      await tap(t, find.text('Type the code'));
      await tap(t, find.text('Go back'));
      await tap(t, find.byType(BackButton));
      for (final problem in ['Broken box', 'Lost box', 'I am late']) {
        await tap(t, find.text('Report a problem'));
        await tap(t, find.text(problem));
        await t.scrollUntilVisible(
          find.text('Send to the branch'),
          200,
          scrollable: find.byType(Scrollable).first,
        );
        await tap(t, find.byType(BackButton));
      }
      await tap(t, find.byType(BackButton));
      await tap(t, find.byIcon(Icons.notifications_outlined));
      expect(find.text('Your trip changed: B-OUT1'), findsOneWidget);
      await tap(t, find.byType(BackButton));
      for (final page in ['Not sent yet (1)', 'Help']) {
        await tap(t, find.byTooltip('Menu'));
        await tap(t, find.text(page));
        await t.drag(find.byType(ListView), const Offset(0, -600));
        await settle(t);
        await tap(t, find.byType(BackButton));
      }
      k.app.lock();
      await settle(t);
      expect(k.app.stage, Stage.pin);
      await close(t);
    });
  }

  testWidgets('PIN: all numbers fit on a short phone', (t) async {
    small(t, size: const Size(360, 592));
    final k = await openHome(t);
    k.app.lock();
    await settle(t);
    await pin(t, '1111'); // with the red message too
    expect(t.getRect(find.text('0')).bottom, lessThan(592 - 10));
    expect(t.getRect(find.text('Hello Dawit. Type your PIN')).top, greaterThan(0));
    await close(t);
  });

  Json alert(String id, String title) => {
    'id': id,
    'type': 'trip',
    'title': title,
    'body': 'Take 3 boxes.',
    'read': false,
    'createdAt': '2026-12-27T06:00:00.000Z',
  };

  testWidgets('alerts: a message goes away by itself, and two together are both shown', (t) async {
    final k = await openHome(t);
    k.server.alerts = [alert('a1', 'New trip: B-1'), alert('a2', 'Trip cancelled: B-2')];
    await t.runAsync(k.app.refresh);
    await settle(t);
    expect(find.text('2 new alerts\nNew trip: B-1\nTrip cancelled: B-2'), findsOneWidget);
    expect(find.text('See'), findsOneWidget);
    for (var i = 0; i < 12; i++) {
      await t.pump(const Duration(seconds: 1));
    }
    expect(find.textContaining('2 new alerts'), findsNothing);
    await close(t);
  });

  testWidgets('an alert that comes while the Alerts page is open is read too', (t) async {
    final k = await openHome(t);
    await tap(t, find.byIcon(Icons.notifications_outlined));
    k.server.alerts = [alert('a1', 'New trip: B-1')];
    await t.runAsync(k.app.refresh);
    await settle(t);
    expect(find.textContaining('new'), findsWidgets);
    expect(k.app.unread, 0);
    expect(k.server.count('POST /alerts'), 1);
    expect(pretend.signals, [Signal.alert]); // it still rings
    expect(find.text('See'), findsNothing); // the page is open already
    await close(t);
  });

  testWidgets('an unfinished form does not write an old waybill number over a newer one', (t) async {
    final k = await openHome(
      t,
      trips: [
        {...tripOut(), 'awbNumber': '071-1111', 'awbPhotoUrl': '/x'},
      ],
    );
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Change waybill or flight'));
    await t.enterText(find.byType(TextField).at(1), 'ET999');
    await tap(t, find.byType(BackButton));
    k.server.trips = [
      {...tripOut(), 'awbNumber': '071-2222', 'awbPhotoUrl': '/x'},
    ];
    await t.runAsync(k.app.refresh);
    await settle(t);
    await tap(t, find.text('Change waybill or flight'));
    expect(find.text('071-2222'), findsOneWidget);
    expect(find.text('ET999'), findsOneWidget);
    await tap(t, find.text('Save'));
    expect(k.server.bodies['POST /trips/OUT1/waybill'], [
      {'flightNumber': 'ET999'},
    ]);
    await close(t);
  });

  testWidgets('a trip without boxes does not say that all are scanned', (t) async {
    await openHome(t, trips: [tripOut(boxes: [])]);
    await tap(t, find.byType(TripCard));
    await tap(t, find.text('Scan boxes').first);
    expect(find.textContaining('All boxes are scanned'), findsNothing);
    expect(find.text('There are no boxes to scan here now.'), findsOneWidget);
    await close(t);
  });

  testWidgets('the phone cannot keep the login: the driver sees why', (t) async {
    final k = Kit(secrets: _FullSecrets());
    await t.pumpWidget(DriverApp(k.app));
    await t.runAsync(k.app.start);
    await settle(t);
    await t.enterText(find.byType(TextField).at(0), '0911000060');
    await t.enterText(find.byType(TextField).at(1), 'right');
    await tap(t, find.widgetWithText(FilledButton, 'Log in'));
    expect(find.textContaining('could not save your login'), findsOneWidget);
    expect(k.app.stage, Stage.login);
    await close(t);
  });

  testWidgets('the screen stays on while the driver scans, but not for ever', (t) async {
    phone = PhoneTools();
    final calls = <String>[];
    const channel = MethodChannel('cargoms/signal');
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(channel, (c) async {
      calls.add(c.method);
      return null;
    });
    addTearDown(() => t.binding.defaultBinaryMessenger.setMockMethodCallHandler(channel, null));
    final screen = ScreenOn()..used();
    await t.pump(const Duration(minutes: 2));
    screen.used(); // one more sticker
    await t.pump(const Duration(minutes: 2));
    expect(calls, ['screenOn']);
    await t.pump(const Duration(minutes: 2));
    expect(calls, ['screenOn', 'screenNormal']);
    screen
      ..used()
      ..stop()
      ..stop();
    await t.pump();
    expect(calls.skip(2), ['screenOn', 'screenNormal']);
  });

  test('company color: white or black letters, always easy to read', () {
    for (final c in [
      ...[0xFF0f766e, 0xFFfde047, 0xFFffffff, 0xFF000000, 0xFF2563eb],
      ...[0xFFf97316, 0xFF0ea5e9, 0xFFef4444, 0xFF16a34a, 0xFFec4899, 0xFFd97706],
    ]) {
      final s = theme(c);
      double contrast(Color a, Color b) {
        final (x, y) = (a.computeLuminance() + 0.05, b.computeLuminance() + 0.05);
        return x > y ? x / y : y / x;
      }

      expect(contrast(s.appBarTheme.backgroundColor!, s.appBarTheme.foregroundColor!), greaterThan(4.5));
      expect(contrast(s.colorScheme.primary, s.colorScheme.onPrimary), greaterThan(4.5), reason: '$c');
    }
  });

  test('words', () {
    expect(ago(DateTime.now()), 'now');
    expect(ago(DateTime.now().subtract(const Duration(minutes: 1))), '1 minute ago');
    expect(ago(DateTime.now().subtract(const Duration(hours: 30))), '1 day ago');
    expect(boxes(1), '1 box');
  });
}

class _FullSecrets extends MemorySecrets {
  @override
  Future<void> write(String key, String value) async => throw PlatformException(code: 'keystore');
}
