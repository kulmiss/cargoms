import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'models.dart';
import 'outbox.dart';
import 'pin.dart';
import 'sticker.dart';
import 'store.dart';

/// Which screen the app shows.
enum Stage { loading, server, login, newPin, pin, off, home }

/// The answer after a scan.
enum ScanMark { ok, already, later, no }

typedef ScanResult = ({ScanMark mark, String title, String text});

/// Everything the screens need. One for the whole app.
class AppState extends ChangeNotifier {
  AppState({required this.store, required this.secrets, required this.api, this.fixedServer = ''})
    : pin = Pin(secrets);

  final Store store;
  final Secrets secrets;
  final Api api;
  final Pin pin;

  /// The address that was put in when the app file was made. Then the driver never types it.
  final String fixedServer;

  Stage stage = Stage.loading;
  Company company = const Company();
  List<int>? logo;
  Me? me;
  List<Trip> trips = [];
  List<TripAlert> alerts = [];
  Outbox? outbox;

  /// Time of the last good answer from the server.
  DateTime? freshAt;
  bool online = true;
  bool busy = false;

  /// CargoMS answered, but not with the trips. Why, in easy English. Null = all is good.
  String? trouble;

  /// Shown on the login page: why the driver must log in again.
  String? loginNote;

  /// New alerts came while the app is open. The newest is the first.
  void Function(List<TripAlert> alerts)? onNewAlert;

  /// Runs each time the driver opens the app, for the phone alerts. (A logout ends them on the server.)
  Future<void> Function()? onLogin;

  int get unread => alerts.where((a) => !a.read).length;
  int get waitingCount => outbox?.waiting.length ?? 0;
  int get problemCount => outbox?.problems.length ?? 0;
  String get lastPhone => _device['phone'] as String? ?? '';

  Json _device = {};
  int _saves = 0;

  /// The last scan got no fast answer. Then the next one does not wait long: the driver has boxes in the hand.
  bool _slow = false;

  void _go(Stage s) {
    stage = s;
    notifyListeners();
  }

  void _keepDevice(Json change) {
    _device = {..._device, ...change};
    _keep('device.json', _device);
  }

  // ---- Start, server and login ----

  Future<void> start() async {
    final saved = store.read('device.json');
    if (saved is Json) _device = saved;
    company = Company.of(_device['company'] as Json? ?? {});
    try {
      logo = await store.file('logo').readAsBytes();
    } on FileSystemException {
      logo = null;
    }
    api.server = fixedServer.isNotEmpty ? fixedServer : _device['server'] as String? ?? '';
    if (api.server.isEmpty) return _go(Stage.server);
    api.token = await secrets.read('token');
    final savedMe = _device['me'];
    if (api.token == null || savedMe is! Json) {
      _go(Stage.login);
      unawaited(loadCompany().catchError((_) {}));
      return;
    }
    _open(Me(savedMe));
    _go(await pin.isSet ? Stage.pin : Stage.newPin);
  }

  /// "cargo.example.com" is made into "https://cargo.example.com". Null when it is not an address.
  static String? cleanServer(String typed, {bool allowHttp = kDebugMode}) {
    var t = typed.trim();
    if (t.isEmpty || t.contains(' ')) return null;
    if (!t.contains('://')) t = 'https://$t';
    final u = Uri.tryParse(t);
    if (u == null || u.host.isEmpty) return null;
    if (u.scheme != 'https' && !(allowHttp && u.scheme == 'http')) return null;
    return u.origin;
  }

  Future<void> setServer(String typed) async {
    final address = cleanServer(typed);
    if (address == null) throw const ApiError(400, 'Please type the address, like cargo.example.com');
    api.server = address;
    try {
      await loadCompany();
    } on ApiError catch (e) {
      api.server = '';
      if (e.offline) rethrow;
      throw const ApiError(
        404,
        'CargoMS is not at this address. Please ask your manager for the right address.',
      );
    }
    api.server = cleanServer(await api.realServer()) ?? address;
    _keepDevice({'server': api.server});
    _go(Stage.login);
  }

  void changeServer() => _go(Stage.server);

  /// The address from before, so nobody has to type it again.
  String get lastServer => _device['server'] as String? ?? '';

  /// The name, logo and color, before the login.
  Future<void> loadCompany() async {
    final j = (await api.get('/settings/public'))['branding'];
    if (j is! Json) throw const ApiError(404, 'This is not CargoMS.');
    await _setCompany(j);
  }

  Future<void> _setCompany(Json j) async {
    final before = company.logoUrl;
    company = Company.of(j);
    _keepDevice({'company': j});
    if (company.logoUrl == null) {
      logo = null;
      store.remove('logo');
    } else if (company.logoUrl != before || logo == null) {
      final fresh = await api.logo(company.logoUrl!);
      if (fresh != null) {
        logo = fresh;
        try {
          store.file('logo').writeAsBytesSync(fresh);
        } on FileSystemException {
          // No free space. It is loaded again next time.
        }
      }
    }
    notifyListeners();
  }

  /// Null = logged in. A text = the ticket for step 2 (the code of the authenticator app).
  Future<String?> login(String phone, String password) async {
    final r = await api.post('/auth/login', {'phone': phone.trim(), 'password': password, 'app': 'driver'});
    _keepDevice({'phone': phone.trim()});
    if (r['step'] == 'setup') {
      throw const ApiError(
        400,
        'Please log in on the website first and set up your authenticator app. Then come back.',
      );
    }
    if (r['step'] == 'code') return r['ticket'] as String;
    await _loggedIn(r['token'] as String);
    return null;
  }

  Future<void> loginCode(String ticket, String code) async {
    final r = await api.post('/auth/login/code', {'ticket': ticket, 'code': code.trim(), 'app': 'driver'});
    await _loggedIn(r['token'] as String);
  }

  Future<void> _loggedIn(String token) async {
    api.token = token;
    final Json now;
    try {
      now = await api.get('/auth/me');
    } on ApiError {
      api.token = null;
      rethrow;
    }
    try {
      await secrets.write('token', token);
      await pin.forget();
    } on PlatformException catch (e) {
      debugPrint('Login not kept: $e');
      api.token = null;
      throw const ApiError(
        400,
        'This phone could not save your login. Please turn the phone off and on, then try again.',
      );
    }
    loginNote = null;
    _keepDevice({'me': now});
    _open(Me(now));
    unawaited(_setCompany(now['branding'] as Json? ?? {}));
    _go(Stage.newPin);
  }

  /// Opens what this driver has on the phone.
  void _open(Me who) {
    me = who;
    outbox?.dispose();
    outbox = Outbox(api: api, store: store, userId: who.id, onSaved: _saved)..addListener(notifyListeners);
    final saved = store.read('trips_${who.id}.json');
    trips = _readTrips(saved is Json ? saved['trips'] : null);
    freshAt = saved is Json ? DateTime.tryParse(saved['at'] as String? ?? '') : null;
    alerts = [];
    trouble = null;
  }

  static List<Trip> _readTrips(Object? list) => [for (final t in list as List? ?? []) Trip(t as Json)];

  // ---- PIN ----

  Future<void> savePin(String typed) async {
    await pin.save(typed);
    await _enter();
  }

  /// Null = right. If not: how many tries are left. 0 = log in again.
  Future<int?> openWithPin(String typed) async {
    final left = await pin.check(typed);
    if (left == null) {
      await _enter();
    } else if (left == 0) {
      await _endLogin('Too many wrong PINs. Please log in with your password.');
    }
    return left;
  }

  Future<void> forgotPin() => _endLogin('Please log in with your password. Then choose a new PIN.');

  /// The phone was put away: ask for the PIN again.
  void lock() {
    if (stage == Stage.home || stage == Stage.off) _go(Stage.pin);
  }

  Future<void> _enter() async {
    _go(me!.appOn ? Stage.home : Stage.off);
    unawaited(refresh());
    unawaited(onLogin?.call());
  }

  /// Boxes and reports that were not sent stay on the phone. They go when the same driver logs in again.
  Future<void> logout() async {
    try {
      await api.post('/auth/logout', {}).timeout(const Duration(seconds: 6));
    } on Exception {
      // No internet, or too slow: the login still ends on this phone.
    }
    await _endLogin(null);
  }

  Future<void> _endLogin(String? why) async {
    api.token = null;
    await secrets.remove('token');
    await pin.forget();
    loginNote = why;
    _go(Stage.login);
  }

  // ---- Trips ----

  ({String? token, Future<void> job})? _refreshing;

  /// Sends what waits, then asks for the trips and the alerts. Never throws.
  Future<void> refresh() {
    final now = _refreshing;
    // One at a time. But a new login does not wait for the old one.
    if (now != null && now.token == api.token) return now.job;
    late final ({String? token, Future<void> job}) mine;
    mine = (
      token: api.token,
      job: _refresh().whenComplete(() {
        if (identical(_refreshing?.job, mine.job)) _refreshing = null;
      }),
    );
    return (_refreshing = mine).job;
  }

  Future<void> _refresh() async {
    final who = me;
    final token = api.token;
    if (who == null || token == null) return;
    busy = true;
    notifyListeners();
    try {
      final forms = outbox!.send();
      await outbox!.sendScans();
      // Photos can take minutes. The trips do not wait for them.
      await forms.timeout(const Duration(seconds: 2), onTimeout: () {});
      final now = await api.get('/auth/me');
      if (me != who || api.token != token) return;
      me = Me(now);
      _keepDevice({'me': now});
      unawaited(_setCompany(now['branding'] as Json? ?? {}));
      if (!me!.appOn) {
        if (stage == Stage.home) stage = Stage.off;
        online = true;
        trouble = null;
        return;
      }
      if (stage == Stage.off) stage = Stage.home;
      Json list;
      int before;
      // Something was saved while the list was on the way: that list may be old. Ask again.
      do {
        before = _saves;
        list = await api.get('/trips?boxes=1');
      } while (before != _saves);
      if (api.token != token) return;
      trips = _readTrips(list['trips']);
      freshAt = DateTime.now();
      _saveTrips();
      online = true;
      _slow = false;
      trouble = null;
      await _loadAlerts();
    } on ApiError catch (e) {
      if (api.token != token) return; // about the login before
      if (e.status == 401) {
        await _endLogin('Your login ended. Please log in again. Your scans are safe on this phone.');
      } else {
        online = !e.offline;
        trouble = e.offline ? null : e.message;
      }
    } catch (e) {
      debugPrint('Strange answer: $e');
      trouble = 'CargoMS gave a strange answer. Please try again, or tell your manager.';
    } finally {
      busy = false;
      notifyListeners();
    }
  }

  void _saveTrips() => _keep('trips_${me!.id}.json', {
    'at': freshAt?.toIso8601String(),
    'trips': [for (final t in trips) t.json],
  });

  /// Good to have, but the app goes on without it when the phone has no free space.
  void _keep(String name, Object value) {
    try {
      store.write(name, value);
    } on FileSystemException catch (e) {
      debugPrint('Not kept: $e');
    }
  }

  /// The server has it now. The list on the phone knows it too, before the next list comes.
  void _saved(Json item) {
    _saves++;
    online = true;
    if (item['type'] == 'scan') {
      _slow = false;
      for (final b in _boxesOf(item)) {
        b.mark(ScanStep.of(item['step'] as String));
      }
    } else if (item['type'] == 'waybill') {
      for (final t in trips.where((t) => t.id == item['tripId'])) {
        _putWaybill(t, item);
      }
    }
    _saveTrips();
  }

  static void _putWaybill(Trip t, Json form) {
    if (form['number'] != '') t.json['awbNumber'] = form['number'];
    if (form['flight'] != null) t.json['flightNumber'] = form['flight'];
    if ((form['photos'] as List).isNotEmpty) t.json['awbPhotoUrl'] = 'phone';
  }

  Iterable<Box> _boxesOf(Json scan) => trips
      .where((t) => t.id == scan['tripId'])
      .expand((t) => t.allBoxes)
      .where((b) => b.label == scan['text']);

  /// The trip with the scans that wait on this phone counted too.
  Trip? trip(String key) {
    final t = trips.where((t) => t.key == key).firstOrNull;
    return t == null ? null : _withWaiting(t);
  }

  List<Trip> get tripsNow => [for (final t in trips) _withWaiting(t)];

  Trip _withWaiting(Trip t) {
    final mine = outbox!.waiting.where((x) => x['tripId'] == t.id).toList();
    if (mine.isEmpty) return t;
    final copy = Trip(jsonDecode(jsonEncode(t.json)) as Json);
    for (final x in mine) {
      if (x['type'] == 'waybill') {
        _putWaybill(copy, x);
      } else if (x['type'] == 'scan') {
        for (final b in copy.allBoxes.where((b) => b.label == x['text'])) {
          b.mark(ScanStep.of(x['step'] as String));
        }
      }
    }
    return copy;
  }

  // ---- Scan ----

  /// One sticker or one typed code. First the phone checks it, so a wrong box is seen also without internet.
  Future<ScanResult> scan(String tripKey, ScanStep step, String text, {Stop? stop}) async {
    final s = readSticker(text);
    if (s == null) {
      return (
        mark: ScanMark.no,
        title: 'Not a box code',
        text: 'Scan the sticker on the box, or type the code, like ADD-48213-1.',
      );
    }
    var found = _find(tripKey, s);
    if (found.isEmpty) {
      // The branch may have added this box a moment ago. Ask for the newest list, but do not wait long.
      if (online) await refresh().timeout(const Duration(seconds: 8), onTimeout: () {});
      found = _find(tripKey, s);
    }
    final name = s.box == null ? s.code : '${s.code}-${s.box}';
    if (found.isEmpty) {
      final other = trips.where((t) => t.key != tripKey && _find(t.key, s).isNotEmpty).firstOrNull;
      return (
        mark: ScanMark.no,
        title: 'STOP: not in this trip',
        text: other != null
            ? '$name is in your other trip: ${other.code}.'
            : '$name is not in this trip. Do not take it.${online ? '' : ' You have no internet, so the list on this phone can be old. If the branch says the box is yours, try again with internet.'}',
      );
    }
    if (found.length > 1) {
      return (
        mark: ScanMark.no,
        title: 'Which box?',
        text:
            '${s.code} has ${found.length} boxes. Scan the sticker on the box, or type the box number too, like ${s.code}-1.',
      );
    }
    final box = found.single;
    if (stop != null && box.toBranchId != stop.id) {
      final right = trip(tripKey)?.stops.where((x) => x.id == box.toBranchId).firstOrNull;
      return (
        mark: ScanMark.no,
        title: 'STOP: wrong branch',
        text: '${box.label} goes to ${right?.name ?? 'another branch'}. Do not give it here.',
      );
    }
    if (box.scanned(step)) {
      return (
        mark: ScanMark.already,
        title: box.label,
        text: 'You scanned this box before. Nothing changed.',
      );
    }
    final t = trip(tripKey)!;
    final sent = await outbox!.add({
      'type': 'scan',
      'text': box.label,
      'step': step.server,
      'tripId': t.id,
      'trip': t.code,
    }, patience: online && !_slow ? const Duration(seconds: 6) : const Duration(milliseconds: 600));
    switch (sent) {
      case SentOk(:final message):
        return (mark: ScanMark.ok, title: box.label, text: message);
      case SentNo(:final error, :final id):
        // The driver sees it now, so it does not have to wait in the list of problems.
        final p = outbox!.problems.where((p) => p['id'] == id).firstOrNull;
        if (p != null) outbox!.clearProblem(p);
        unawaited(refresh());
        return (mark: ScanMark.no, title: box.label, text: error);
      case SentLater(:final offline, :final text):
        _slow = true;
        if (offline) online = false;
        notifyListeners();
        return (mark: ScanMark.later, title: box.label, text: text);
    }
  }

  List<Box> _find(String tripKey, Sticker s) => [
    for (final b in trip(tripKey)?.allBoxes ?? const <Box>[])
      if ((b.code == s.code || b.oldCode == s.code) && (s.box == null || s.box == b.number)) b,
  ];

  // ---- Alerts ----

  Future<void> _loadAlerts() async {
    final list = (await api.get('/alerts'))['alerts'] as List;
    final fresh = [
      for (final a in list.cast<Json>())
        if (a['type'] == 'trip') TripAlert(a),
    ];
    // Ring only for alerts this phone did not show before.
    final seen = {...(_device['seenAlerts'] as List? ?? []).cast<String>()};
    final news = fresh.where((a) => !a.read && !seen.contains(a.id)).toList();
    alerts = fresh;
    if (news.isNotEmpty) {
      _keepDevice({
        'seenAlerts': [for (final a in fresh) a.id],
      });
      onNewAlert?.call(news);
    }
  }

  Future<void> readAlerts() async {
    if (unread == 0) return;
    try {
      // "Read" is for all alerts. So first get the newest: one that came just now must still ring.
      await _loadAlerts();
      await api.post('/alerts', {});
      alerts = [
        for (final a in alerts) TripAlert({...a.json, 'read': true}),
      ];
      notifyListeners();
    } on ApiError {
      // They stay new. Next time.
    }
  }

  // ---- A form that is not finished (Android may close the app while the camera is open) ----

  Json draft(String key) => (store.read('drafts_${me!.id}.json') as Json?)?[key] as Json? ?? {};

  Json get drafts => store.read('drafts_${me!.id}.json') as Json? ?? {};

  void saveDraft(String key, Json? value) {
    final all = drafts;
    if (value == null) {
      all.remove(key);
    } else {
      all[key] = value;
    }
    _keep('drafts_${me!.id}.json', all);
  }

  /// Photos that came after Android closed the app: they go in the form that opened the camera.
  Future<void> rescuePhotos(List<String> paths) async {
    if (me == null) return;
    for (final MapEntry(:key, :value) in drafts.entries.toList()) {
      final d = {...value as Json};
      if (d.remove('camera') == null) continue;
      final photos = [...(d['photos'] as List? ?? [])];
      for (final p in paths) {
        photos.add(await store.keepPhoto(p, newId()));
      }
      paths = [];
      d['photos'] = photos;
      final empty = photos.isEmpty && d['flight'] == null && (d['note'] as String? ?? '').trim().isEmpty;
      saveDraft(key, empty ? null : d);
    }
    notifyListeners();
  }
}
