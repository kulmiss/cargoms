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
  const SentLater();
}

/// Everything the driver did that the server does not know yet. It is on the phone until the server answers,
/// also when the app is closed or the phone is turned off.
///
/// An item is a map: id, type (scan, waybill, report, damage), at, tripId, trip (the code), and its own fields.
class Outbox extends ChangeNotifier {
  Outbox({required this.api, required this.store, required this.userId, this.onScanSaved}) {
    final saved = store.read(_file);
    if (saved is Json) {
      waiting.addAll((saved['waiting'] as List).cast<Json>());
      problems.addAll((saved['problems'] as List).cast<Json>());
    }
  }

  final Api api;
  final Store store;

  /// Two drivers on one phone: each one has their own list.
  final String userId;

  /// The server saved this scan: the list of boxes on the phone can change too.
  final void Function(Json scan)? onScanSaved;

  /// Not sent yet, the oldest first.
  final List<Json> waiting = [];

  /// The server said no to these. The driver must read them.
  final List<Json> problems = [];

  String get _file => 'outbox_$userId.json';

  final Map<String, Completer<Sent>> _listeners = {};
  Future<void>? _running;
  bool _closed = false;

  /// The login ended or the app is turned off: the reason why sending stopped. Null = no such problem.
  ApiError? stopped;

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
    unawaited(send());
    try {
      return await answer.future.timeout(patience, onTimeout: () => const SentLater());
    } finally {
      _listeners.remove(id);
    }
  }

  /// Sends everything that waits. Safe to call at any time.
  Future<void> send() => _running ??= _sendAll().whenComplete(() => _running = null);

  Future<void> _sendAll() async {
    final tried = <String>{}; // try each one only once in this round
    stopped = null;
    try {
      for (;;) {
        final next = waiting.where((x) => !tried.contains(x['id'])).toList();
        if (next.isEmpty || _closed) return;
        final scans = next.where((x) => x['type'] == 'scan').take(100).toList();
        // Scans go first and together. Then the forms, one by one, because photos are slow.
        final now = scans.isEmpty ? [next.first] : scans;
        tried.addAll(now.map((x) => x['id'] as String));
        if (scans.isEmpty) {
          await _sendForm(now.single);
        } else {
          await _sendScans(scans);
        }
      }
    } on ApiError catch (e) {
      if (e.status == 401 || e.status == 403) stopped = e;
    } catch (e) {
      debugPrint('Sending stopped: $e'); // a strange answer. Everything stays on the phone.
    } finally {
      // Whoever still waits for an answer hears: later.
      for (final l in _listeners.values) {
        if (!l.isCompleted) l.complete(const SentLater());
      }
      if (!_closed) notifyListeners();
    }
  }

  Future<void> _sendScans(List<Json> scans) async {
    final answer = await api.post('/scan/many', {
      'phoneTime': DateTime.now().toUtc().toIso8601String(),
      'scans': [
        for (final s in scans) {'id': s['id'], 'text': s['text'], 'step': s['step'], 'at': s['at']},
      ],
    });
    for (final a in (answer['answers'] as List).cast<Json>()) {
      final scan = scans.firstWhere((s) => s['id'] == a['id']);
      if (a['ok'] == true) {
        onScanSaved?.call(scan);
        _finish(scan, SentOk(a['message'] as String? ?? 'Saved.'));
      } else if (a['retry'] == true) {
        _tell(scan, const SentLater());
      } else {
        _finish(scan, SentNo(a['error'] as String, id: scan['id'] as String));
      }
    }
    _save();
  }

  Future<void> _sendForm(Json form) async {
    try {
      final photos = await _photos(form);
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
          final item = await api.get('/damage/item?code=${Uri.encodeQueryComponent(form['box'] as String)}');
          final shipment = item['shipment'] as Json;
          _check();
          await api.post('/damage', {
            'shipmentId': shipment['id'],
            'boxNumbers': [shipment['box']],
            'note': form['note'],
            'photos': photos,
          }, formKey: id);
      }
      _finish(form, const SentOk('Sent to the branch.'));
      // First the list, then the photos: a form that is still in the list needs them.
      if (_save() && !_closed) store.dropPhotos((form['photos'] as List? ?? []).cast<String>());
      return;
    } on ApiError catch (e) {
      // No internet or no login: stop, everything stays on the phone.
      if (e.offline || e.status == 401 || (e.status == 403 && !await _allowed())) rethrow;
      if (e.tryLater) return _tell(form, const SentLater());
      _finish(form, SentNo(e.message, id: form['id'] as String));
    } catch (e) {
      debugPrint('This form waits: $e'); // for example a photo that cannot be read now. The others still go.
      return _tell(form, const SentLater());
    }
    _save();
  }

  /// Another driver logged in while this was on the way: it is not theirs, so it must not go with their login.
  void _check() {
    if (_closed) throw const ApiError.offline();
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
