import 'package:material_ui/material_ui.dart';

import 'widgets.dart';

/// New, changed and cancelled trips.
class AlertsScreen extends StatefulWidget {
  const AlertsScreen({super.key});

  @override
  State<AlertsScreen> createState() => _AlertsScreenState();
}

class _AlertsScreenState extends State<AlertsScreen> {
  late final Set<String> _new;

  @override
  void initState() {
    super.initState();
    final app = AppScope.read(context);
    _new = {
      for (final a in app.alerts)
        if (!a.read) a.id,
    };
    WidgetsBinding.instance.addPostFrameCallback((_) => app.readAlerts());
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
