import 'package:material_ui/material_ui.dart';

import '../core/app_state.dart';
import '../core/models.dart';
import '../core/phone.dart';
import 'forms.dart';
import 'home.dart';
import 'scan.dart';
import 'widgets.dart';

/// One trip, step by step.
class TripScreen extends StatelessWidget {
  const TripScreen(this.tripKey, {super.key});

  final String tripKey;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.trip(tripKey);
    if (t == null) {
      return const AppPage(
        title: 'Trip',
        children: [
          Note('This trip is not on your list any more. Ask the branch if you still have boxes of it.'),
        ],
      );
    }
    final canScan = app.me!.on('scan');
    final all = t.boxes().length;
    final lost = t.allBoxes.where((b) => b.lost).length;
    return AppPage(
      title: t.code,
      onRefresh: app.refresh,
      children: [
        Text(
          t.toAirport ? 'To the airport' : 'From the airport',
          style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
        ),
        Text(
          [
            boxes(all),
            t.items == 1 ? '1 item' : '${t.items} items',
            if (t.flight.isNotEmpty) 'Flight ${t.flight}',
            '${t.from['city']} to ${t.toCity}',
          ].join('  ·  '),
        ),
        if (lost > 0)
          Note.wait(
            '${boxes(lost)} of this trip ${lost == 1 ? 'is' : 'are'} marked as lost and not counted.',
          ),
        if (!canScan) const Note('Scanning is turned off now. Ask your manager.'),
        if (t.toAirport) ...[
          _Step(
            number: 1,
            title: 'Take the boxes at the branch',
            trip: t,
            step: ScanStep.takeAtBranch,
            canScan: canScan && !t.done,
            place: (
              name: t.from['branch'] as String,
              address: t.from['address'] as String? ?? '',
              phone: t.from['phone'] as String? ?? '',
            ),
          ),
          _Step(
            number: 2,
            title: 'Give the boxes at the airport',
            trip: t,
            step: ScanStep.giveAtAirport,
            canScan: canScan && !t.done,
          ),
          _Waybill(t),
        ] else ...[
          if (t.waybill.isNotEmpty)
            Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Air waybill. Show this number at the airport to get the boxes:'),
                  SelectableText(
                    t.waybill,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
                  ),
                ],
              ),
            ),
          _Step(
            number: 1,
            title: 'Take the boxes at the airport',
            trip: t,
            step: ScanStep.takeAtAirport,
            canScan: canScan,
          ),
          for (final (i, s) in t.stops.indexed)
            _Step(
              number: i + 2,
              title: 'Give the boxes to the branch',
              trip: t,
              step: ScanStep.giveAtBranch,
              stop: s,
              canScan: canScan,
              place: (name: s.name, address: s.address, phone: s.phone),
            ),
        ],
        BigButton(
          'Report a problem',
          icon: Icons.report_outlined,
          second: true,
          onPressed: () async => _problem(context, app, t),
        ),
        _AllBoxes(t),
      ],
    );
  }

  Future<void> _problem(BuildContext context, AppState app, Trip t) async {
    final kind = await showModalBottomSheet<ProblemKind>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => SafeArea(
        child: SingleChildScrollView(
          child: Column(
            children: [
              for (final k in ProblemKind.values)
                if (k != ProblemKind.broken || app.me!.on('damage'))
                  ListTile(
                    minTileHeight: 64,
                    leading: Icon(k.icon),
                    title: Text(k.title),
                    subtitle: Text(k.help),
                    onTap: () => Navigator.pop(context, k),
                  ),
            ],
          ),
        ),
      ),
    );
    if (kind != null && context.mounted) open(context, ProblemScreen(tripKey: t.key, kind: kind));
  }
}

typedef _Place = ({String name, String address, String phone});

class _Step extends StatelessWidget {
  const _Step({
    required this.number,
    required this.title,
    required this.trip,
    required this.step,
    required this.canScan,
    this.stop,
    this.place,
  });

  final int number;
  final String title;
  final Trip trip;
  final ScanStep step;
  final bool canScan;
  final Stop? stop;
  final _Place? place;

  /// Fits at the top of a small phone.
  String get _short => switch (step) {
    ScanStep.takeAtBranch => 'Take at the branch',
    ScanStep.giveAtAirport => 'Give at the airport',
    ScanStep.takeAtAirport => 'Take at the airport',
    ScanStep.giveAtBranch => 'Give to the branch',
  };

  @override
  Widget build(BuildContext context) {
    final all = trip.boxes(stopId: stop?.id).length;
    final done = trip.count(step, stopId: stop?.id);
    final p = place;
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$number. $title',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
          ),
          if (p != null) ...[
            const SizedBox(height: 4),
            Row(
              children: [
                Expanded(child: Text([p.name, if (p.address.isNotEmpty) p.address].join('\n'))),
                if (p.phone.isNotEmpty)
                  IconButton.outlined(
                    tooltip: 'Call ${p.name}',
                    icon: const Icon(Icons.call),
                    onPressed: () => phone.call(p.phone),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 12),
          Progress('Scanned', done, all),
          if (canScan) ...[
            const SizedBox(height: 14),
            BigButton(
              'Scan boxes',
              icon: Icons.qr_code_scanner,
              second: done >= all,
              onPressed: () async =>
                  open(context, ScanScreen(tripKey: trip.key, step: step, stop: stop, title: _short)),
            ),
          ],
        ],
      ),
    );
  }
}

class _Waybill extends StatelessWidget {
  const _Waybill(this.trip);

  final Trip trip;

  @override
  Widget build(BuildContext context) => Panel(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          '3. Air waybill and flight',
          style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 4),
        Text(
          trip.waybill.isEmpty
              ? 'The airline gives you this paper. Type its number and take a photo of it.'
              : 'Number: ${trip.waybill}\n${trip.hasWaybillPhoto ? 'Photo: added' : 'Photo: not added yet'}',
        ),
        Text(
          trip.flight.isEmpty
              ? 'Flight: not known yet. Please write it here too.'
              : 'Flight: ${trip.flight}. Is it another flight? Change it here.',
        ),
        const SizedBox(height: 14),
        BigButton(
          trip.waybill.isEmpty ? 'Add the air waybill' : 'Change waybill or flight',
          icon: Icons.description_outlined,
          second: trip.waybill.isNotEmpty,
          onPressed: () async => open(context, WaybillScreen(tripKey: trip.key)),
        ),
      ],
    ),
  );
}

class _AllBoxes extends StatelessWidget {
  const _AllBoxes(this.trip);

  final Trip trip;

  @override
  Widget build(BuildContext context) {
    final t = trip;
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: ExpansionTile(
        title: const Text('See all boxes'),
        children: [
          for (final b in t.allBoxes)
            ListTile(
              dense: true,
              leading: Icon(
                b.lost
                    ? Icons.help_outline
                    : b.done(t.steps.last)
                    ? Icons.check_circle
                    : b.done(t.steps.first)
                    ? Icons.local_shipping_outlined
                    : Icons.radio_button_unchecked,
                color: b.lost
                    ? stopRed
                    : b.done(t.steps.last)
                    ? okGreen
                    : null,
              ),
              title: Text(b.label),
              subtitle: Text(
                b.lost
                    ? 'Marked as lost'
                    : b.done(t.steps.last)
                    ? (t.toAirport ? 'Given at the airport' : 'Given to the branch')
                    : b.done(t.steps.first)
                    ? 'With you'
                    : 'Not taken yet',
              ),
            ),
        ],
      ),
    );
  }
}
