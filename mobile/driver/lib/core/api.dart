import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

/// Something went wrong with a call to CargoMS. The text is easy English and can be shown as it is.
class ApiError implements Exception {
  const ApiError(this.status, this.message, {this.field}) : slow = false;

  /// No internet, or the server did not answer.
  const ApiError.offline([
    this.message = 'No internet. Please check your connection and try again.',
    this.slow = false,
  ]) : status = 0,
       field = null;

  final int status;
  final String message;
  final String? field;

  /// There is internet, but the answer did not come in time. A smaller thing may still go through.
  final bool slow;

  bool get offline => status == 0;

  /// Nothing was saved because of a problem on the way or on the server. Send it again later.
  bool get tryLater => offline || status == 408 || status == 409 || status == 429 || status >= 500;

  @override
  String toString() => message;
}

typedef Json = Map<String, dynamic>;

/// Talks to the CargoMS server. All rules stay on the server.
class Api {
  Api({required this.server, http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;

  /// Like https://cargo.example.com (no slash at the end).
  String server;
  String? token;

  static const _wait = Duration(seconds: 20);
  static const _photoWait = Duration(seconds: 90);

  Uri url(String path) => Uri.parse('$server/api/v1$path');

  Map<String, String> get _login => {if (token != null) 'authorization': 'Bearer $token'};

  Future<Json> get(String path) => _read(() => _client.get(url(path), headers: _login).timeout(_wait));

  /// [formKey]: the same form sent again is saved only once.
  Future<Json> post(String path, Json body, {String? formKey}) => _read(
    () => _client
        .post(
          url(path),
          headers: {..._login, 'content-type': 'application/json', 'x-form-key': ?formKey},
          body: jsonEncode(body),
        )
        .timeout(_wait),
  );

  /// Sends one photo. Gives back its address on the server.
  Future<String> upload(String folder, File photo) async {
    final answer = await _read(() async {
      final request = http.MultipartRequest('POST', url('/uploads?folder=$folder'))
        ..headers.addAll(_login)
        ..files.add(await http.MultipartFile.fromPath('file', photo.path));
      return http.Response.fromStream(await _client.send(request).timeout(_photoWait)).timeout(_photoWait);
    });
    return answer['url'] as String;
  }

  /// Some web addresses send people on to another one (example.com to www.example.com). A phone follows that when it
  /// reads, but not when it sends, so a login would fail. This is the address at the end of the way.
  Future<String> realServer() async {
    final asked = url('/settings/public');
    try {
      final r = await _client.send(http.Request('GET', asked)).timeout(_wait);
      await r.stream.drain<void>().timeout(_wait);
      if (r case http.BaseResponseWithUrl(url: final end) when end.path == asked.path) return end.origin;
    } catch (_) {
      // Then the typed address is used.
    }
    return server;
  }

  /// The company logo. Null when it cannot be loaded.
  Future<List<int>?> logo(String path) async {
    try {
      final r = await _client.get(Uri.parse(server).resolve(path)).timeout(_wait);
      return r.statusCode == 200 ? r.bodyBytes : null;
    } catch (_) {
      return null;
    }
  }

  Future<Json> _read(Future<http.Response> Function() call) async {
    final http.Response r;
    try {
      r = await call();
    } on TlsException {
      throw const ApiError.offline(
        'We cannot make a safe connection. Please check the date and time of this phone, then try again.',
      );
    } on TimeoutException {
      throw const ApiError.offline('The internet is too slow now. Please try again.', true);
    } on SocketException {
      throw const ApiError.offline();
    } on http.ClientException {
      throw const ApiError.offline();
    }
    Json? data;
    try {
      final read = jsonDecode(utf8.decode(r.bodyBytes));
      if (read is Json) data = read;
    } on FormatException {
      // Not from CargoMS: for example the login page of a hotel Wi-Fi, or the server is starting.
    }
    if (data == null) {
      throw ApiError(
        r.statusCode >= 500 ? r.statusCode : 0,
        'CargoMS does not answer now. Please check your internet and try again.',
      );
    }
    if (r.statusCode >= 400) {
      throw ApiError(
        r.statusCode,
        data['error'] is String ? data['error'] as String : 'Something went wrong. Please try again.',
        field: data['field'] is String ? data['field'] as String : null,
      );
    }
    return data;
  }
}
