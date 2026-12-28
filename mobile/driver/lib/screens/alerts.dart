import 'package:material_ui/material_ui.dart';

import 'widgets.dart';

/// New, changed and cancelled trips.
class AlertsScreen extends StatefulWidget {
  const AlertsScreen({super.key});

  static const _name = 'alerts';

  static Route<void> route() => MaterialPageRoute<void>(
    settings: const RouteSettings(name: _name),
    builder: (_) => const AlertsScreen(),
  );

  /// True = this page is on top now.
  static bool isOpen(NavigatorState nav) {
    Route<dynamic>? top;
    nav.popUntil((r) {
      top = r;
      return true;
    });
    return top?.settings.name == _name;
  }

  @override
  State<AlertsScreen> createState() => _AlertsScreenState();
}

class _AlertsScreenState extends State<AlertsScreen> {
  final _new = <String>{};
  bool _reading = false;

  /// At the start, and each time an alert comes while this page is open: the driver sees it, so it is read.
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final app = AppScope.of(context);
    if (app.unread == 0) return;
    _new.addAll([
      for (final a in app.alerts)
        if (!a.read) a.id,
    ]);
    if (_reading) return;
    _reading = true;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      try {
        await app.readAlerts();
      } finally {
        _reading = false;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return AppPage(
      title: 'Alerts',
      onRefresh: app.refresh,
      gap: 10,
      children: [
        if (!app.online) const Note.wait('No internet. New alerts come when you have internet.'),
        if (app.alerts.isEmpty && app.online) const Text('No alerts yet.'),
        for (final a in app.alerts)
          Panel(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  switch (a.level) {
                    'danger' => Icons.cancel,
                    'warn' => Icons.change_circle,
                    _ => Icons.add_circle,
                  },
                  color: switch (a.level) {
                    'danger' => stopRed,
                    'warn' => waitAmber,
                    _ => okGreen,
                  },
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(a.title, style: const TextStyle(fontWeight: FontWeight.bold)),
                      if (a.body.isNotEmpty) Text(a.body),
                      Text(
                        '${ago(a.at)}${_new.contains(a.id) ? '  ·  new' : ''}',
                        style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}
