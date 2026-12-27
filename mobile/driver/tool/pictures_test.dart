// Makes pictures of the app for the guide, with made-up trips: see README.md.
import 'dart:io';

import 'package:cargoms_driver/app.dart';
import 'package:cargoms_driver/core/phone.dart';
import 'package:cargoms_driver/screens/home.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import '../test/fake_server.dart';

const fonts = '/opt/flutter/bin/cache/artifacts/material_fonts';

/// A drawn sticker in place of the camera.
class PicturePhone extends FakePhone {
  @override
  Widget scanner(void Function(String text) onCode) {
    see = onCode;
    return Container(
      color: const Color(0xFF7C5A3A),
      alignment: Alignment.center,
      child: Container(
        padding: const EdgeInsets.all(12),
        color: Colors.white,
        child: const Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.qr_code_2, size: 130, color: Colors.black),
            Text(
              'ADD-10001-2',
              style: TextStyle(fontWeight: FontWeight.bold, color: Colors.black),
            ),
          ],
        ),
      ),
    );
  }
}

void main() {
  setUpAll(() async {
    Future<void> load(String family, List<String> files) async {
      final loader = FontLoader(family);
      for (final f in files) {
        loader.addFont(File('$fonts/$f').readAsBytes().then((b) => ByteData.view(b.buffer)));
      }
      await loader.load();
    }

    await load('Roboto', ['Roboto-Regular.ttf', 'Roboto-Medium.ttf', 'Roboto-Bold.ttf']);
    await load('MaterialIcons', ['MaterialIcons-Regular.otf']);
  });

  testWidgets('pictures', (t) async {
    t.view
      ..physicalSize = const Size(780, 1600)
      ..devicePixelRatio = 2;
    final pretend = PicturePhone();
    phone = pretend;
    debugDisableShadows = false;

    Future<void> settle() async {
      for (var i = 0; i < 9; i++) {
        await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 25)));
        await t.pump(const Duration(milliseconds: 400));
      }
    }

    Future<void> tap(Finder f) async {
      await t.ensureVisible(f);
      await t.pump(const Duration(milliseconds: 300));
      await t.runAsync(() => t.tap(f));
      await settle();
    }

    Future<void> picture(String name) =>
        expectLater(find.byType(MaterialApp), matchesGoldenFile('pictures/$name.png'));

    final k = Kit()
      ..server.trips = [
        tripOut(
          boxes: [
            box('ADD-10001', 1, taken: true),
            box('ADD-10001', 2),
            box('ADD-10002', 1, taken: true),
            box('ADD-10003', 1),
          ],
        ),
        tripIn(),
      ]
      ..server.alerts = [
        for (final (i, (title, body, level)) in [
          ('New trip: B-IN1', 'Bring it from the airport. It is with the airline now.', 'info'),
          ('Your trip changed: B-OUT1', 'Do not take: ADD-10009. Leave it at the branch.', 'warn'),
          ('Trip cancelled: B-ADD-0698', 'Another driver has this trip now.', 'danger'),
        ].indexed)
          {
            'id': 'a$i',
            'type': 'trip',
            'title': title,
            'body': body,
            'level': level,
            'read': i > 0,
            'createdAt': DateTime.now().subtract(Duration(minutes: 4 + i * 70)).toUtc().toIso8601String(),
          },
      ];
    k.server.scanText = 'Taken from the branch.';
    await t.runAsync(k.app.start);
    await t.pumpWidget(DriverApp(k.app));
    k.app.onNewAlert = null; // no message at the bottom in the pictures
    await settle();
    await t.enterText(find.byType(TextField).first, '0911223344');
    await t.enterText(find.byType(TextField).last, 'secret12');
    FocusManager.instance.primaryFocus?.unfocus();
    await settle();
    await picture('1-login');
    await t.runAsync(() => k.app.login('0911223344', 'right'));
    await t.runAsync(() => k.app.savePin('2580'));
    await settle();
    k.app.lock();
    await settle();
    await tap(find.text('2'));
    await tap(find.text('5'));
    await picture('2-pin');
    await tap(find.text('8'));
    await tap(find.text('0'));
    await picture('3-trips');
    await tap(find.byType(TripCard).first);
    await picture('4-trip');
    await tap(find.text('Scan boxes').first);
    pretend.see('ADD-10001-2');
    await settle();
    await picture('5-scan');
    pretend.see('ADD-99999-1');
    await settle();
    await picture('6-stop');
    await tap(find.byType(BackButton));
    await tap(find.text('Report a problem'));
    await picture('7-problem');
    await tap(find.text('Broken box'));
    await t.enterText(find.byType(TextField).last, 'One side is open.');
    FocusManager.instance.primaryFocus?.unfocus();
    await settle();
    await picture('8-broken-box');
    await t.enterText(find.byType(TextField).last, '');
    await tap(find.byType(BackButton));
    await tap(find.byType(BackButton));
    await tap(find.byIcon(Icons.notifications_outlined));
    await picture('9-alerts');
    await tap(find.byType(BackButton));
    k.server.internet = false;
    await tap(find.byType(TripCard).first);
    await tap(find.text('Scan boxes').first);
    pretend.see('ADD-10003-1');
    await settle();
    await picture('10-no-internet');
    await t.pumpWidget(const SizedBox());
    t.view.reset();
    debugDisableShadows = true;
  });
}
