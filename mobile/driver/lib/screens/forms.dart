import 'dart:io';

import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app_state.dart';
import '../core/models.dart';
import '../core/outbox.dart';
import '../core/phone.dart';
import '../core/sticker.dart';
import 'home.dart';
import 'widgets.dart';

enum ProblemKind {
  broken('Broken box', 'A box is broken, wet or open.', Icons.broken_image_outlined),
  lost('Lost box', 'You cannot find a box.', Icons.search_off),
  late('I am late', 'The trip takes longer.', Icons.schedule);

  const ProblemKind(this.title, this.help, this.icon);

  final String title;
  final String help;
  final IconData icon;
}

// A draft has a key: "waybill|BATCH:OUT" or "broken|BATCH:OUT".
String draftName(String key, AppState app) {
  final [what, tripKey] = key.split('|');
  final trip = app.trips.where((t) => t.key == tripKey).firstOrNull?.code ?? '';
  final name = what == 'waybill' ? 'Air waybill and flight' : ProblemKind.values.byName(what).title;
  return trip.isEmpty ? name : '$name, trip $trip';
}

void openDraft(BuildContext context, String key) {
  final [what, tripKey] = key.split('|');
  open(
    context,
    what == 'waybill'
        ? WaybillScreen(tripKey: tripKey)
        : ProblemScreen(tripKey: tripKey, kind: ProblemKind.values.byName(what)),
  );
}

/// The same for both forms: text and photos are kept on the phone while the driver fills the form.
mixin _Draft<T extends StatefulWidget> on State<T> {
  final note = TextEditingController();
  List<String> photos = [];
  String? box;
  String? error;
  late final AppState app;

  String get draftKey;

  /// The text that this form keeps.
  String get written => note.text;

  /// What this form keeps next to the text, the box and the photos.
  Json get extra => {};

  @override
  void initState() {
    super.initState();
    app = AppScope.read(context);
    final d = app.draft(draftKey);
    note.text = d['note'] as String? ?? '';
    box = d['box'] as String?;
    photos = [
      for (final p in d['photos'] as List? ?? [])
        if (File(p as String).existsSync()) p,
    ];
  }

  @override
  void dispose() {
    note.dispose();
    super.dispose();
  }

  bool get _empty => note.text.trim().isEmpty && photos.isEmpty;

  /// The form is on its way. Nothing can change now.
  bool sending = false;

  void keep({bool camera = false}) {
    if (sending) return;
    app.saveDraft(
      draftKey,
      _empty && !camera
          ? null
          : {'note': written, 'box': box, 'photos': photos, ...extra, if (camera) 'camera': true},
    );
  }

  Future<void> addPhoto() async {
    if (sending) return;
    keep(camera: true); // the phone may close the app now
    final text = written;
    final more = extra;
    String? path;
    try {
      path = await phone.takePhoto();
      if (path != null) path = await app.store.keepPhoto(path, newId());
    } catch (_) {
      if (mounted) setState(() => error = 'The camera did not work. Please try again.');
    }
    if (path != null) photos = [...photos, path];
    if (!mounted) {
      // The camera was open for a long time, so the PIN page closed this form. The photo goes in the draft.
      final nothing = photos.isEmpty && text.trim().isEmpty && more.isEmpty;
      return app.saveDraft(draftKey, nothing ? null : {'note': text, 'box': box, 'photos': photos, ...more});
    }
    setState(() {});
    keep();
  }

  Future<void> drop(String path) async {
    setState(() => photos = [...photos]..remove(path));
    keep();
    app.store.dropPhotos([path]);
  }

  Future<void> throwAway() async {
    if (sending) return;
    final yes = await ask(
      context,
      title: 'Delete this form?',
      text: 'The text and the photos are deleted.',
      yes: 'Delete',
    );
    if (!yes || !mounted) return;
    app.saveDraft(draftKey, null);
    app.store.dropPhotos(photos);
    Navigator.pop(context);
  }

  Future<void> sendForm(Json item) async {
    if (sending) return;
    FocusScope.of(context).unfocus();
    // On the phone first. Then the draft can go.
    final answer = app.outbox!.add({
      ...item,
      'photos': photos,
    }, patience: Duration(seconds: app.online ? 15 : 1));
    app.saveDraft(draftKey, null);
    setState(() => sending = true);
    final sent = await answer;
    if (!mounted) return;
    sending = false;
    if (sent is SentNo) {
      // The driver can put it right here. So it is a form again, not a problem in the list.
      final p = app.outbox!.problems.where((p) => p['id'] == sent.id).firstOrNull;
      if (p != null) app.outbox!.takeBack(p);
      keep();
      setState(() => error = sent.error);
      return;
    }
    final toast = ScaffoldMessenger.of(context);
    Navigator.pop(context);
    toast.showSnackBar(
      SnackBar(content: Text(sent is SentOk ? 'Sent to the branch.' : (sent as SentLater).text)),
    );
    await app.refresh();
  }

  /// No typing, no new photos and no deleting while the form is on its way. The back button of the phone still works.
  Widget still(AppPage page) => AbsorbPointer(absorbing: sending, child: page);

  Widget photoPart(String button, int max) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      if (photos.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              for (final (i, p) in photos.indexed)
                Stack(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: Image.file(
                        File(p),
                        width: 132,
                        height: 132,
                        cacheWidth: 300,
                        fit: BoxFit.cover,
                        semanticLabel: 'Photo ${i + 1}',
                        errorBuilder: (_, _, _) =>
                            const SizedBox.square(dimension: 132, child: Icon(Icons.image)),
                      ),
                    ),
                    Positioned(
                      right: 2,
                      top: 2,
                      child: IconButton.filled(
                        tooltip: 'Delete photo ${i + 1}',
                        icon: const Icon(Icons.close),
                        onPressed: () => drop(p),
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ),
      if (photos.length < max)
        BigButton(
          photos.isEmpty ? button : 'Take one more photo',
          icon: Icons.photo_camera,
          second: true,
          onPressed: addPhoto,
        ),
    ],
  );
}

/// The number and the photo of the air waybill, and the flight. The real flight is often known only at the airport.
class WaybillScreen extends StatefulWidget {
  const WaybillScreen({required this.tripKey, super.key});

  final String tripKey;

  @override
  State<WaybillScreen> createState() => _WaybillScreenState();
}

class _WaybillScreenState extends State<WaybillScreen> with _Draft {
  @override
  String get draftKey => 'waybill|${widget.tripKey}';

  final _flight = TextEditingController();

  /// The numbers that are saved already.
  late final String _before;
  late final String _flightBefore;

  /// The flight that the driver wrote. Null = no change, so a newer number of the branch is never written over.
  String? get _newFlight {
    final f = _flight.text.trim().toUpperCase();
    return f.isEmpty || f == _flightBefore ? null : f;
  }

  @override
  Json get extra => {'flight': ?_newFlight};

  /// Only a number that the driver changed. The branch may write a newer one before this form is finished.
  @override
  String get written => _sameNumber ? '' : note.text;

  bool get _sameNumber => note.text.trim().isEmpty || note.text.trim() == _before;

  /// The same numbers and no photo: nothing to finish.
  @override
  bool get _empty => photos.isEmpty && _sameNumber && _newFlight == null;

  @override
  void initState() {
    super.initState();
    final trip = app.trip(widget.tripKey);
    _before = trip?.waybill ?? '';
    _flightBefore = trip?.flight ?? '';
    if (note.text.trim().isEmpty) note.text = _before;
    _flight.text = app.draft(draftKey)['flight'] as String? ?? _flightBefore;
  }

  @override
  void dispose() {
    _flight.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => error = null);
    final trip = app.trip(widget.tripKey);
    if (trip == null) return setState(() => error = 'This trip is not on your list any more.');
    final flight = _newFlight;
    // Nothing is new, and the number is there already: nothing to send.
    if (_empty && _before.isNotEmpty) return Navigator.pop(context);
    // Only the flight is new: the waybill stays as it is, or comes later.
    final onlyFlight = flight != null && photos.isEmpty && _sameNumber;
    // Not changed: not sent, so a newer number of the branch is never written over.
    final number = _sameNumber ? '' : note.text.trim();
    if (!onlyFlight && number.length < 3 && (_before.isEmpty || !_sameNumber)) {
      return setState(() => error = 'Please type the waybill number.');
    }
    if (!onlyFlight && photos.isEmpty && !trip.hasWaybillPhoto) {
      final yes = await ask(
        context,
        title: 'No photo?',
        text: 'A photo of the paper helps the branch. Do you want to save without a photo?',
        yes: 'Save without photo',
      );
      if (!yes || !mounted) return;
    }
    await sendForm({
      'type': 'waybill',
      'tripId': trip.id,
      'trip': trip.code,
      'number': number,
      'flight': ?flight,
    });
  }

  @override
  Widget build(BuildContext context) => still(
    AppPage(
      title: 'Waybill and flight',
      actions: [
        IconButton(tooltip: 'Delete this form', icon: const Icon(Icons.delete_outline), onPressed: throwAway),
      ],
      children: [
        const Text(
          'The air waybill is the paper from the airline. The number is at the top, like 071-12345675.',
        ),
        TextField(
          controller: note,
          maxLength: 40,
          autocorrect: false,
          enableSuggestions: false,
          decoration: const InputDecoration(labelText: 'Waybill number', counterText: ''),
          onChanged: (_) => keep(),
        ),
        TextField(
          controller: _flight,
          maxLength: 20,
          autocorrect: false,
          enableSuggestions: false,
          textCapitalization: TextCapitalization.characters,
          decoration: const InputDecoration(
            labelText: 'Flight number',
            hintText: 'ET 108',
            helperText: 'Are the boxes on another flight? Write the right number.',
            helperMaxLines: 3,
            counterText: '',
          ),
          onChanged: (_) => keep(),
        ),
        photoPart('Take a photo of the paper', 1),
        if (error != null) Note.problem(error!),
        BigButton('Save', onPressed: _save),
      ],
    ),
  );
}

/// Broken box, lost box, late trip.
class ProblemScreen extends StatefulWidget {
  const ProblemScreen({required this.tripKey, required this.kind, super.key});

  final String tripKey;
  final ProblemKind kind;

  @override
  State<ProblemScreen> createState() => _ProblemScreenState();
}

class _ProblemScreenState extends State<ProblemScreen> with _Draft {
  @override
  String get draftKey => '${widget.kind.name}|${widget.tripKey}';

  bool get _broken => widget.kind == ProblemKind.broken;
  bool get _late => widget.kind == ProblemKind.late;

  /// Boxes that can have this problem.
  List<Box> _choices(Trip t) {
    final open = t.openCodes;
    return [
      for (final b in t.allBoxes)
        if (_broken ? open.contains(b.code) && !b.lost : b.json['branchIn'] != true && !b.lost) b,
    ];
  }

  Future<void> _scanBox() async {
    final text = await Navigator.push(context, MaterialPageRoute<String>(builder: (_) => const _OneScan()));
    if (text == null || !mounted) return;
    final s = readSticker(text);
    final t = app.trip(widget.tripKey);
    final found = t == null || s == null
        ? <Box>[]
        : _choices(t)
              .where((b) => (b.code == s.code || b.oldCode == s.code) && (s.box == null || s.box == b.number))
              .toList();
    final b = found.length == 1 ? found.single : null;
    setState(() {
      error = found.isEmpty
          ? 'This box is not in this trip.'
          : b == null
          ? 'This item has ${found.length} boxes. Please choose the box from the list.'
          : null;
      if (b != null) box = b.label;
    });
    keep();
  }

  Future<void> _send() async {
    setState(() => error = null);
    final trip = app.trip(widget.tripKey);
    if (trip == null) {
      return setState(() => error = 'This trip is not on your list any more. Please call the branch.');
    }
    if (!_late && !_choices(trip).any((b) => b.label == box)) {
      return setState(() => error = 'Please choose the box.');
    }
    if (note.text.trim().length < 3) return setState(() => error = 'Please write what happened.');
    if (_broken && photos.isEmpty) return setState(() => error = 'Please take a photo of the broken box.');
    await sendForm({
      'type': _broken ? 'damage' : 'report',
      'kind': _late ? 'LATE' : 'LOST',
      'tripId': trip.id,
      'trip': trip.code,
      if (!_late) 'box': box,
      'note': note.text.trim(),
    });
  }

  @override
  Widget build(BuildContext context) {
    final trip = AppScope.of(context).trip(widget.tripKey);
    final choices = trip == null ? <Box>[] : _choices(trip);
    return still(
      AppPage(
        title: widget.kind.title,
        actions: [
          IconButton(
            tooltip: 'Delete this form',
            icon: const Icon(Icons.delete_outline),
            onPressed: throwAway,
          ),
        ],
        children: [
          Text(
            _late
                ? 'Tell the branch why you are late. They get an alert.'
                : 'Tell the branch about the box. They get an alert.',
          ),
          if (!_late) ...[
            DropdownButtonFormField<String>(
              // A new key shows the box that was scanned.
              key: ValueKey(box),
              initialValue: choices.any((b) => b.label == box) ? box : null,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Which box?'),
              items: [for (final b in choices) DropdownMenuItem(value: b.label, child: Text(b.label))],
              onChanged: (v) {
                setState(() => box = v);
                keep();
              },
            ),
            if (_broken)
              BigButton('Scan the box', icon: Icons.qr_code_scanner, second: true, onPressed: _scanBox),
          ],
          TextField(
            controller: note,
            minLines: 3,
            maxLines: 6,
            maxLength: 500,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(
              labelText: 'What happened?',
              hintText: switch (widget.kind) {
                ProblemKind.broken => 'One side is open.',
                ProblemKind.lost => 'It was not with the other boxes.',
                ProblemKind.late => 'The road is closed. I need 1 more hour.',
              },
            ),
            onChanged: (_) => keep(),
          ),
          photoPart(_broken ? 'Take a photo' : 'Take a photo (you can skip this)', 4),
          if (error != null) Note.problem(error!),
          BigButton('Send to the branch', icon: Icons.send, onPressed: _send),
        ],
      ),
    );
  }
}

/// Reads one sticker and goes back.
class _OneScan extends StatefulWidget {
  const _OneScan();

  @override
  State<_OneScan> createState() => _OneScanState();
}

class _OneScanState extends State<_OneScan> {
  bool _done = false;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Scan the box')),
    body: ColoredBox(
      color: Colors.black,
      child: phone.scanner((text) {
        if (_done) return;
        _done = true;
        Navigator.pop(context, text);
      }),
    ),
  );
}
