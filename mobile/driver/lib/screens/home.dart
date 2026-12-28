import 'package:material_ui/material_ui.dart';

import '../core/app_state.dart';
import '../core/models.dart';
import 'alerts.dart';
import 'forms.dart';
import 'help.dart';
import 'trip.dart';
import 'waiting.dart';
import 'widgets.dart';

void open(BuildContext context, Widget screen) =>
    Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));

/// My trips.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final trips = app.tripsNow;
    final now = trips.where((t) => !_over(t)).toList();
    final old = trips.where(_over).toList();
    final small = Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold);
    return AppPage(
      title: 'My trips',
      onRefresh: app.refresh,
      actions: [
        IconButton(
          tooltip: app.unread == 0 ? 'Alerts' : 'Alerts: ${app.unread} new',
          icon: Badge.count(
            count: app.unread,
            isLabelVisible: app.unread > 0,
            child: const Icon(Icons.notifications_outlined),
          ),
          onPressed: () => Navigator.push(context, AlertsScreen.route()),
        ),
        _Menu(app),
      ],
      children: [
        if (!app.online)
          Note.wait(
            app.freshAt == null
                ? 'No internet. Please connect one time to get your trips.'
                : 'No internet. You can still scan. This list is from ${ago(app.freshAt!)}.',
          ),
        if (app.trouble != null) Note.problem(app.trouble!),
        if (app.problemCount > 0)
          Note.problem(
            app.problemCount == 1
                ? '1 thing was not saved. Please look.'
                : '${app.problemCount} things were not saved. Please look.',
            onTap: () => open(context, const WaitingScreen()),
          ),
        if (app.waitingCount > 0)
          Note.wait(
            '${app.waitingCount} not sent yet. ${app.waitingCount == 1 ? 'It goes by itself' : 'They go by themselves'} when you have internet.',
            onTap: () => open(context, const WaitingScreen()),
          ),
        for (final d in app.drafts.entries)
          Note(
            'You did not finish: ${draftName(d.key, app)}',
            icon: Icons.edit_note,
            onTap: () => openDraft(context, d.key),
          ),
        if (now.isEmpty && app.busy && app.freshAt == null)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 48),
            child: Column(
              children: [
                CircularProgressIndicator(),
                SizedBox(height: 16),
                Text('Getting your trips. Please wait.', textAlign: TextAlign.center),
              ],
            ),
          )
        else if (now.isEmpty && app.freshAt != null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 48),
            child: Column(
              children: [
                Icon(Icons.local_shipping_outlined, size: 64, color: Theme.of(context).colorScheme.outline),
                const SizedBox(height: 12),
                Text('No trips now', style: small),
                const Text(
                  'The branch gives you a trip. You get an alert here.',
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          ),
        for (final t in now) TripCard(t),
        if (old.isNotEmpty) Text('Finished', style: small),
        for (final t in old) TripCard(t),
      ],
    );
  }

  /// To the airport: finished when all boxes are with the airline. From the airport: when all are at the branches.
  static bool _over(Trip t) =>
      t.toAirport ? t.done : t.boxes().isNotEmpty && t.count(ScanStep.giveAtBranch) == t.boxes().length;
}

class _Menu extends StatelessWidget {
  const _Menu(this.app);

  final AppState app;

  Future<void> _logout(BuildContext context) async {
    final yes = await ask(
      context,
      title: 'Log out?',
      text: app.waitingCount == 0
          ? 'You need your password to log in again.'
          : '${app.waitingCount} not sent yet. They stay on this phone and go when you log in again on this phone.',
      yes: 'Log out',
    );
    if (yes) await app.logout();
  }

  @override
  Widget build(BuildContext context) => PopupMenuButton<void Function()>(
    tooltip: 'Menu',
    onSelected: (run) => run(),
    itemBuilder: (_) => [
      PopupMenuItem(enabled: false, child: Text(app.me?.name ?? '')),
      PopupMenuItem(
        value: () => open(context, const WaitingScreen()),
        child: Text('Not sent yet (${app.waitingCount})'),
      ),
      PopupMenuItem(value: () => open(context, const HelpScreen()), child: const Text('Help')),
      PopupMenuItem(value: app.lock, child: const Text('Lock the app')),
      PopupMenuItem(value: () => _logout(context), child: const Text('Log out')),
    ],
  );
}

class TripCard extends StatelessWidget {
  const TripCard(this.trip, {super.key});

  final Trip trip;

  @override
  Widget build(BuildContext context) {
    final t = trip;
    final last = t.steps.last;
    return Panel(
      onTap: () => open(context, TripScreen(t.key)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                t.toAirport ? Icons.flight_takeoff : Icons.flight_land,
                color: Theme.of(context).colorScheme.primary,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  t.toAirport ? 'To the airport' : 'From the airport',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
                ),
              ),
              const Icon(Icons.chevron_right),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            t.toAirport
                ? 'Take from ${t.from['branch']}. The boxes fly to ${t.toCity}.'
                : 'Bring to ${t.stops.map((s) => s.name).join(', ')}.',
          ),
          Text(
            [t.code, if (t.flight.isNotEmpty) 'Flight ${t.flight}', boxes(t.boxes().length)].join('  ·  '),
            style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
          const SizedBox(height: 12),
          Progress(
            t.toAirport ? 'Given at the airport' : 'Given to the branch',
            t.count(last),
            t.boxes().length,
          ),
        ],
      ),
    );
  }
}
