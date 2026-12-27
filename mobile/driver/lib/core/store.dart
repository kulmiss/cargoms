import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Small files on the phone: trips, scans that wait, photos.
class Store {
  Store(this.dir);

  final Directory dir;

  File file(String name) => File('${dir.path}/$name');

  /// Null when there is nothing, or when the file is broken.
  Object? read(String name) {
    for (final f in [file(name), file('$name.old')]) {
      try {
        if (f.existsSync()) return jsonDecode(f.readAsStringSync());
      } catch (_) {
        // Broken. Try the copy from before.
      }
    }
    return null;
  }

  /// First a new file, then the names change. So a phone that turns off in the middle never loses the old one.
  void write(String name, Object value) {
    final now = file(name);
    final fresh = file('$name.new')..writeAsStringSync(jsonEncode(value), flush: true);
    if (now.existsSync()) now.renameSync('${now.path}.old');
    fresh.renameSync(now.path);
  }

  void remove(String name) {
    for (final f in [file(name), file('$name.old')]) {
      if (f.existsSync()) f.deleteSync();
    }
  }

  /// Keeps a copy of a photo here. Android may delete the first one at any time.
  Future<String> keepPhoto(String path, String id) async {
    final folder = Directory('${dir.path}/photos')..createSync(recursive: true);
    final kept = (await File(path).copy('${folder.path}/$id.jpg')).path;
    dropPhotos([path]); // the first one only takes space now
    return kept;
  }

  void dropPhotos(Iterable<String> paths) {
    for (final p in paths) {
      try {
        File(p).deleteSync();
      } on FileSystemException {
        // It is gone already.
      }
    }
  }
}

/// The login and the PIN. Locked by the phone, so other apps cannot read them.
abstract interface class Secrets {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> remove(String key);
}

class PhoneSecrets implements Secrets {
  const PhoneSecrets();

  static const _box = FlutterSecureStorage();

  @override
  Future<String?> read(String key) async {
    try {
      return await _box.read(key: key);
    } on PlatformException {
      return null; // the phone lost its key: the driver logs in again, the scans are still here
    }
  }

  @override
  Future<void> write(String key, String value) => _box.write(key: key, value: value);
  @override
  Future<void> remove(String key) => _box.delete(key: key);
}
