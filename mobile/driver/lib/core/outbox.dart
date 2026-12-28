import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';

import 'api.dart';
import 'models.dart';
import 'store.dart';

String newId() {
  final random = Random.secure();
  return [for (var i = 0; i < 16; i++) random.nextInt(256).toRadixString(16).padLeft(2, '0')].join();
}

/// What happened with one scan or one form.
sealed class Sent {
  const Sent();
}

/// The server saved it.
class SentOk extends Sent {
  const SentOk(this.message);
  final String message;
}

/// The server said no. Nothing was saved.
class SentNo extends Sent {
  const SentNo(this.error, {this.id});
  final String error;

  /// Its number in the list of problems. Null = it is not in that list.
  final String? id;
}

/// It stays on the phone and goes later.
class SentLater extends Sent {
  const SentLater({this.offline = false});

  /// True = there is no internet. False = it takes long, or the server could not save it now.
  final bool offline;

  String get text => offline
      ? 'Saved on this phone. It will be sent when you have internet.'
      : 'Saved on this phone. It goes to the branch by itself.';
}

/// Everything the driver did that the server does not know yet. It is on the phone until the server answers,
/// also when the app is closed or the phone is turned off.
///
/// An item is a map: id, type (scan, waybill, report, damage), at, tripId, trip (the code), and its own fields.
class Outbox extends ChangeNotifier {
  Outbox({required this.api, required this.store, required this.userId, this.onSaved}) {
    final saved = store.read(_file);
    _login; // now, not at the first use
    if (saved is Json) {
      waiting.addAll((saved['waiting'] as List).cast<Json>());
      problems.addAll((saved['problems'] as List).cast<Json>());
    }
  }

  final Api api;
  final Store store;

  /// Two drivers on one phone: each one has their own list.
  final String userId;

  /// The server saved this: the trips on the phone can change too.
  final void Function(Json item)? onSaved;

  /// Not sent yet, the oldest first.
  final List<Json> waiting = [];

  /// The server said no to these. The driver must read them.
  final List<Json> problems = [];

  String get _file => 'outbox_$userId.json';

  final Map<String, Completer<Sent>> _listeners = {};
  Future<void>? _scansOnWay;
  Future<void>? _formsOnWay;
  bool _closed = false;

  /// The login of this driver. After a log out nothing more is sent, and never with the login of the next driver.
  late final String? _login = api.token;
  bool get _over => _closed || api.token != _login;

  static bool _isScan(Json x) => x['type'] == 'scan';

  /// False = the phone could not keep it (no free space).
  bool _save() {
    if (_closed) return true; // a new login has its own list now
    var kept = true;
    try {
      store.write(_file, {'waiting': waiting, 'problems': problems});
    } on FileSystemException {
      kept = false;
    }
    notifyListeners();
    return kept;
  }

  /// Tells who waits for an answer: later.
  void _later(bool Function(Json) which, {bool offline = false}) {
    for (final x in waiting.where(which)) {
      _tell(x, SentLater(offline: offline));
    }
  }

  /// Keeps it on the phone first, then sends it. The answer comes after at most [patience].
  Future<Sent> add(Json item, {Duration patience = const Duration(seconds: 6)}) async {
    final id = newId();
    waiting.add({'id': id, 'at': DateTime.now().toUtc().toIso8601String(), ...item});
    if (!_save()) {
      // Never say "saved" when it is not.
      waiting.removeWhere((x) => x['id'] == id);
      notifyListeners();
      return const SentNo(
        'Not saved. This phone has no free space. Please delete some photos or videos, then try again.',
      );
    }
    final answer = _listeners[id] = Completer<Sent>();
    unawaited(_isScan(item) ? sendScans() : _sendForms());
    try {
      return await answer.future.timeout(patience, onTimeout: () => const SentLater());
    } finally {
      _listeners.remove(id);
    }
  }

  /// Sends everything that waits. Safe to call at any time.
  Future<void> send() async {
    await Future.wait([sendScans(), _sendForms()]);
  }

  /// Scans have their own way: they never wait for a slow photo.
  Future<void> sendScans() => _scansOnWay ??= _way(_isScan, (tried) {
    final next = waiting.where((x) => _isScan(x) && !tried.contains(x['id'])).take(100).toList();
    if (next.isEmpty) return null;
    tried.addAll(next.map((x) => x['id'] as String));
    return _postScans(next);
  }, () => _scansOnWay = null);

  /// Waybills and reports, one by one, because photos are slow.
  Future<void> _sendForms() => _formsOnWay ??= _way((x) => !_isScan(x), (tried) {
    final next = _nextForm(tried);
    if (next == null) return null;
    tried.add(next['id'] as String);
    return _sendForm(next).then((_) {
      // It was not taken now, and there are more to send: the driver does not wait for those.
      if (_nextForm(tried) != null) _tell(next, const SentLater());
    });
  }, () => _formsOnWay = null);

  /// The oldest form, but one without photos goes first: "I am late" must not wait for a heavy photo.
  Json? _nextForm(Set<String> tried) {
    final ready = <Json>[];
    final waybills = <Object?>{};
    for (final x in waiting.where((x) => !_isScan(x))) {
      // Two waybills of one trip: the older one goes first, so the newest number is the one that stays.
      if (x['type'] == 'waybill' && !waybills.add(x['tripId'])) continue;
      if (!tried.contains(x['id'])) ready.add(x);
    }
    bool light(Json x) => (x['photos'] as List? ?? []).isEmpty;
    return ready.where(light).firstOrNull ?? ready.firstOrNull;
  }

  /// Sends one after the other until [step] gives null: nothing more. Each thing is tried only once in this round.
  /// Nothing may wait between that null and [end]. If not, a scan that is added there is told "later" and stays.
  Future<void> _way(
    bool Function(Json) mine,
    Future<void>? Function(Set<String> tried) step,
    void Function() end,
  ) async {
    await null; // so [end] never comes before the caller has kept this job
    final tried = <String>{};
    var offline = false;
    try {
      while (!_over) {
        final job = step(tried);
        if (job == null) break;
        await job;
      }
    } on ApiError catch (e) {
      offline = e.offline && !e.slow;
    } catch (e) {
      debugPrint('Sending stopped: $e'); // a strange answer. Everything stays on the phone.
    } finally {
      end(); // first: whoever hears "later" may send again at once
      _later(mine, offline: offline); // whoever still waits for an answer
      if (!_closed) notifyListeners();
    }
  }

  Future<void> _postScans(List<Json> scans) async {
    final answer = await api.post('/scan/many', {
      'phoneTime': DateTime.now().toUtc().toIso8601String(),
      'scans': [
        for (final s in scans) {'id': s['id'], 'text': s['text'], 'step': s['step'], 'at': s['at']},
      ],
    });
    for (final a in (answer['answers'] as List).cast<Json>()) {
      final scan = scans.firstWhere((s) => s['id'] == a['id']);
      if (a['ok'] == true) {
        onSaved?.call(scan);
        _finish(scan, SentOk(a['message'] as String? ?? 'Saved.'));
      } else if (a['retry'] != true) {
        _finish(scan, SentNo(a['error'] as String, id: scan['id'] as String));
      }
    }
    _save();
  }

  Future<void> _sendForm(Json form) async {
    var photosSent = false;
    try {
      final photos = await _photos(form);
      photosSent = true;
      final id = form['id'] as String;
      _check();
      switch (form['type']) {
        case 'waybill':
          await api.post('/trips/${form['tripId']}/waybill', {
            if (form['number'] != '') 'awbNumber': form['number'],
            if (form['flight'] != null) 'flightNumber': form['flight'],
            if (photos.isNotEmpty) 'awbPhotoUrl': photos.first,
          });
        case 'report':
          await api.post('/trips/${form['tripId']}/report', {
            'kind': form['kind'],
            if (form['box'] != null) 'box': form['box'],
            'note': form['note'],
            'photos': photos,
          }, formKey: id);
        case 'damage':
          // Kept with the form: when only the answer was lost, the same form goes again, also after the pick up.
          var shipment = form['item'] as Json?;
          if (shipment == null) {
            final item = await api.get(
              '/damage/item?code=${Uri.encodeQueryComponent(form['box'] as String)}',
            );
            shipment = form['item'] = item['shipment'] as Json;
            _check();
            _save();
          }
          await api.post('/damage', {
            'shipmentId': shipment['id'],
            'boxNumbers': [shipment['box']],
            'note': form['note'],
            'photos': photos,
          }, formKey: id);
      }
      onSaved?.call(form);
      _finish(form, const SentOk('Sent to the branch.'));
      // First the list, then the photos: a form that is still in the list needs them.
      if (_save() && !_closed) store.dropPhotos((form['photos'] as List? ?? []).cast<String>());
      return;
    } on ApiError catch (e) {
      // This photo is too heavy for the internet here. The other forms still go.
      if (e.slow && !photosSent && !_over) return;
      // No internet or no login: stop, everything stays on the phone.
      if (e.offline || e.status == 401 || (e.status == 403 && !await _allowed())) rethrow;
      if (e.tryLater) return;
      _finish(form, SentNo(e.message, id: form['id'] as String));
    } catch (e) {
      debugPrint('This form waits: $e'); // for example a photo that cannot be read now. The others still go.
      return;
    }
    _save();
  }

  /// Another driver logged in while this was on the way: it is not theirs, so it must not go with their login.
  void _check() {
    if (_over) throw const ApiError.offline();
  }

  /// "403" can mean: the app is turned off now. Then nothing is thrown away.
  Future<bool> _allowed() async => Me(await api.get('/auth/me')).appOn;

  /// Sends the photos that are not on the server yet. Their addresses are kept, so no photo is sent two times.
  Future<List<String>> _photos(Json form) async {
    final photos = (form['photos'] as List? ?? []).cast<String>();
    final sent = (form['sent'] ??= <String, dynamic>{}) as Json;
    for (final path in photos) {
      if (sent[path] != null || !File(path).existsSync()) continue;
      sent[path] = await api.upload(form['type'] == 'waybill' ? 'proof' : 'damage', File(path));
      _check();
      _save();
    }
    return [
      for (final path in photos)
        if (sent[path] != null) sent[path] as String,
    ];
  }

  void _finish(Json item, Sent answer) {
    waiting.remove(item);
    if (answer is SentNo) problems.add({...item, 'error': answer.error});
    _tell(item, answer);
  }

  void _tell(Json item, Sent answer) {
    final l = _listeners[item['id']];
    if (l != null && !l.isCompleted) l.complete(answer);
  }

  /// The driver read the problem.
  void clearProblem(Json problem) {
    problems.remove(problem);
    store.dropPhotos((problem['photos'] as List? ?? []).cast<String>());
    _save();
  }

  /// The driver puts the form right and sends it again: out of the list, but the photos stay.
  void takeBack(Json problem) {
    problems.remove(problem);
    _save();
  }

  @override
  void dispose() {
    _closed = true;
    super.dispose();
  }
}
