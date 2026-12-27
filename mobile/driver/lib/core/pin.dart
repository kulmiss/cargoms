import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';

import 'store.dart';

/// The short PIN that opens the app. After [tries] wrong PINs the driver must type the password again.
class Pin {
  Pin(this._secrets);

  final Secrets _secrets;
  static const length = 4;
  static const tries = 5;

  Future<bool> get isSet async => await _secrets.read('pin') != null;

  /// Too easy to guess: 1111, 1234, 4321.
  static bool tooEasy(String pin) =>
      {for (var d = 0; d < 10; d++) '$d' * length}.contains(pin) ||
      '01234567890'.contains(pin) ||
      '09876543210'.contains(pin);

  Future<void> save(String pin) async {
    final random = Random.secure();
    final salt = base64Encode([for (var i = 0; i < 16; i++) random.nextInt(256)]);
    await _secrets.write('pin', '$salt.${_hash(pin, salt)}');
    await _secrets.remove('pinWrong');
  }

  /// How many tries are left. Null = the PIN is right.
  Future<int?> check(String pin) async {
    final saved = (await _secrets.read('pin'))?.split('.');
    // Count first: closing the app in the middle does not give a free try.
    final wrong = int.parse(await _secrets.read('pinWrong') ?? '0') + 1;
    await _secrets.write('pinWrong', '$wrong');
    if (saved != null && saved.length == 2 && wrong <= tries && _hash(pin, saved[0]) == saved[1]) {
      await _secrets.remove('pinWrong');
      return null;
    }
    return max(0, tries - wrong);
  }

  Future<void> forget() async {
    await _secrets.remove('pin');
    await _secrets.remove('pinWrong');
  }

  static String _hash(String pin, String salt) {
    final mac = Hmac(sha256, utf8.encode(salt));
    var h = mac.convert(utf8.encode(pin)).bytes;
    // Many rounds, so guessing is slow. Not too many: cheap phones must open fast.
    for (var i = 0; i < 5000; i++) {
      h = mac.convert(h).bytes;
    }
    return base64Encode(h);
  }
}
