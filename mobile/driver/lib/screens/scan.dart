import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../core/app_state.dart';
import '../core/models.dart';
import '../core/phone.dart';
import 'waiting.dart';
import 'widgets.dart';

/// The camera, the answer in big letters, and which boxes are still missing.
class ScanScreen extends StatefulWidget {
  const ScanScreen({required this.tripKey, required this.step, required this.title, this.stop, super.key});

  final String tripKey;
  final ScanStep step;
  final String title;
  final Stop? stop;

  @override
  State<ScanScreen> createState() => _ScanScreenState();
}

class _ScanScreenState extends State<ScanScreen> {
  ScanResult? _result;
  bool _busy = false;
  String _last = '';
  DateTime _lastAt = DateTime(2000);

  /// The camera sees the same sticker many times in one second. Count it once.
  void _camera(String text) {
    final now = DateTime.now();
    final same = text == _last && now.difference(_lastAt) < const Duration(seconds: 3);
    if (same) _lastAt = now;
    if (same || _busy || ModalRoute.of(context)?.isCurrent == false) return;
    _last = text;
    _lastAt = now;
    unawaited(_scan(text));
  }

  Future<void> _scan(String text) async {
    if (_busy) return;
    setState(() => _busy = true);
    ScanResult r;
    try {
      r = await AppScope.read(context).scan(widget.tripKey, widget.step, text, stop: widget.stop);
    } catch (e) {
      debugPrint('Scan: $e');
      r = (mark: ScanMark.no, title: 'Not saved', text: 'Something went wrong. Please scan this box again.');
    }
    if (!mounted) return;
    _lastAt = DateTime.now();
    unawaited(phone.signal(r.mark == ScanMark.no ? Signal.no : Signal.ok));
    setState(() {
      _result = r;
      _busy = false;
    });
  }

  Future<void> _type() async {
    if (_busy) return; // the box before is not ready yet: this code would be lost
    final text = await showDialog<String>(context: context, builder: (_) => const _TypeCode());
    if (text != null && text.trim().isNotEmpty && mounted) await _scan(text);
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.trip(widget.tripKey);
    if (t == null) {
      return AppPage(
        title: widget.title,
        children: const [Note.problem('This trip is not on your list any more. Do not take more boxes.')],
      );
    }
    final all = t.boxes(stopId: widget.stop?.id);
    final missing = all.where((b) => !b.done(widget.step)).toList();
    final height = MediaQuery.sizeOf(context).height;
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: SafeArea(
        child: Column(
          children: [
            SizedBox(
              height: (height * 0.34).clamp(140, 360).toDouble(),
              width: double.infinity,
              child: ColoredBox(color: Colors.black, child: phone.scanner(_camera)),
            ),
            if (_busy) const LinearProgressIndicator() else const SizedBox(height: 4),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                children: [
                  _Answer(_result),
                  if (app.problemCount > 0) ...[
                    const SizedBox(height: 14),
                    // A "no" can come late, when the driver has the next box in the hand.
                    Note.problem(
                      app.problemCount == 1
                          ? '1 thing was not saved. Please look.'
                          : '${app.problemCount} things were not saved. Please look.',
                      onTap: () => Navigator.push(
                        context,
                        MaterialPageRoute<void>(builder: (_) => const WaitingScreen()),
                      ),
                    ),
                  ],
                  const SizedBox(height: 14),
                  Progress(
                    widget.stop == null ? 'Scanned' : 'Scanned for ${widget.stop!.name}',
                    all.length - missing.length,
                    all.length,
                  ),
                  const SizedBox(height: 14),
                  if (all.isEmpty)
                    const Note('There are no boxes to scan here now.')
                  else if (missing.isEmpty)
                    BigButton('All boxes are scanned. Finish', onPressed: () async => Navigator.pop(context)),
                  if (missing.isEmpty) const SizedBox(height: 14),
                  // Also when all are scanned: a lost box can come back.
                  BigButton(
                    'Type the code',
                    icon: Icons.keyboard,
                    second: true,
                    onPressed: _busy ? null : _type,
                  ),
                  if (missing.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    Text(
                      'Still missing (${missing.length})',
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final b in missing.take(60)) Chip(label: Text(b.label)),
                        if (missing.length > 60) Chip(label: Text('and ${missing.length - 60} more')),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Answer extends StatelessWidget {
  const _Answer(this.result);

  final ScanResult? result;

  @override
  Widget build(BuildContext context) {
    final r = result;
    final (color, icon) = switch (r?.mark) {
      null => (const Color(0xFF475569), Icons.qr_code_scanner),
      ScanMark.ok => (okGreen, Icons.check_circle),
      ScanMark.already => (infoBlue, Icons.info),
      ScanMark.later => (waitAmber, Icons.schedule),
      ScanMark.no => (stopRed, Icons.cancel),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(14)),
        child: Row(
          children: [
            Icon(icon, color: Colors.white, size: 38),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    r?.title ?? 'Ready to scan',
                    style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.bold),
                  ),
                  Text(
                    r?.text ?? 'Hold the camera over the sticker on the box.',
                    style: const TextStyle(color: Colors.white),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TypeCode extends StatefulWidget {
  const _TypeCode();

  @override
  State<_TypeCode> createState() => _TypeCodeState();
}

class _TypeCodeState extends State<_TypeCode> {
  final _text = TextEditingController();

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _done() => Navigator.pop(context, _text.text);

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Type the code'),
    content: TextField(
      controller: _text,
      autofocus: true,
      autocorrect: false,
      enableSuggestions: false,
      textCapitalization: TextCapitalization.characters,
      decoration: const InputDecoration(
        hintText: 'ADD-48213-1',
        helperText: 'The code is under the square on the sticker.',
        helperMaxLines: 2,
      ),
      onSubmitted: (_) => _done(),
    ),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Go back')),
      TextButton(onPressed: _done, child: const Text('Save this box')),
    ],
  );
}
