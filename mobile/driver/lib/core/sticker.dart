/// One box: the item code and the number of the box.
typedef Sticker = ({String code, int? box});

final _link = RegExp(r'/t/([a-z]{3}-?\d{5,6})', caseSensitive: false);
final _typed = RegExp(r'^([A-Za-z]{3})[\s\-–—_]{0,3}(\d{5,6})(?:[\s\-–—/.]{1,3}(\d{1,2}))?$');

/// Reads a sticker or a typed code. The same rules as the server (src/modules/scan/parse.ts):
/// https://site/t/ADD-48213?b=2, ADD-48213, ADD-48213-2, add48213/2, add 48213.
/// Null when it is not a CargoMS code.
Sticker? readSticker(String raw) {
  final t = raw.trim();
  String? code;
  int? box;
  final uri = Uri.tryParse(t);
  if (uri != null && uri.hasScheme && uri.host.isNotEmpty) {
    code = _link.firstMatch(uri.path)?.group(1);
    try {
      box = int.tryParse(uri.queryParameters['b'] ?? uri.queryParameters['B'] ?? '');
    } on FormatException {
      box = null; // a strange link
    }
  } else {
    final m = _typed.firstMatch(t);
    if (m != null) {
      code = '${m[1]}-${m[2]}';
      box = int.tryParse(m[3] ?? '');
    }
  }
  if (code == null) return null;
  code = code.toUpperCase();
  if (!code.contains('-')) code = '${code.substring(0, 3)}-${code.substring(3)}';
  return (code: code, box: box);
}
