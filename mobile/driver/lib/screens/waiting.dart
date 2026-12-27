import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/models.dart';
import 'widgets.dart';

/// What the server does not know yet, and what the server did not take.
class WaitingScreen extends StatelessWidget {
  const WaitingScreen({super.key});

  static String _name(Json x) => switch (x['type']) {
    'scan' => switch (ScanStep.of(x['step'] as String)) {
      ScanStep.takeAtBranch => 'Box ${x['text']}: taken at the branch',
      ScanStep.giveAtAirport => 'Box ${x['text']}: given at the airport',
      ScanStep.takeAtAirport => 'Box ${x['text']}: taken at the airport',
      ScanStep.giveAtBranch => 'Box ${x['text']}: given to the branch',
    },
    'waybill' => [
      if (x['number'] != '')
        'Air waybill ${x['number']}'
      else if (x['flight'] == null)
        'Photo of the air waybill',
      if (x['flight'] != null) 'Flight ${x['flight']}',
    ].join(', '),
    'damage' => 'Broken box ${x['box']}',
    _ => x['kind'] == 'LOST' ? 'Lost box ${x['box']}' : 'You are late',
  };

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final outbox = app.outbox!;
    Widget row(Json x, {Widget? below}) => Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(_name(x), style: const TextStyle(fontWeight: FontWeight.bold)),
          Text(
            'Trip ${x['trip']}  ·  ${ago(DateTime.parse(x['at'] as String).toLocal())}',
            style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
          if (below != null) ...[const SizedBox(height: 8), below],
        ],
      ),
    );
    return AppPage(
      title: 'Not sent yet',
      onRefresh: app.refresh,
      gap: 10,
      children: [
        if (outbox.problems.isNotEmpty)
          const Note.problem('These were not saved. Read why, then tell the branch.'),
        for (final p in outbox.problems)
          row(
            p,
            below: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  p['error'] as String,
                  style: const TextStyle(color: stopRed, fontWeight: FontWeight.w600),
                ),
                if (p['note'] != null) Text('You wrote: ${p['note']}'),
                const SizedBox(height: 10),
                BigButton('OK, I read it', second: true, onPressed: () async => outbox.clearProblem(p)),
              ],
            ),
          ),
        if (outbox.waiting.isEmpty)
          const Note('Everything else is sent.', color: okGreen, icon: Icons.check_circle)
        else
          BigButton('Send now', icon: Icons.send, onPressed: app.refresh),
        if (outbox.waiting.isNotEmpty && !app.online)
          const Note.wait('No internet. Do not delete the app: these are only on this phone.'),
        for (final x in outbox.waiting) row(x),
      ],
    );
  }
}
