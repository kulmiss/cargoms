import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'core/app_state.dart';
import 'core/models.dart';
import 'core/phone.dart';
import 'screens/alerts.dart';
import 'screens/home.dart';
import 'screens/login.dart';
import 'screens/widgets.dart';

class DriverApp extends StatefulWidget {
  const DriverApp(this.state, {super.key});

  final AppState state;

  @override
  State<DriverApp> createState() => _DriverAppState();
}

class _DriverAppState extends State<DriverApp> with WidgetsBindingObserver {
  static const _lockAfter = Duration(minutes: 5);
  static const _askEvery = Duration(seconds: 45);

  final _nav = GlobalKey<NavigatorState>();
  final _toast = GlobalKey<ScaffoldMessengerState>();
  Timer? _timer;
  DateTime? _awaySince;
  late Stage _stage;

  AppState get app => widget.state;

  @override
  void initState() {
    super.initState();
    _stage = app.stage;
    WidgetsBinding.instance.addObserver(this);
    app.addListener(_changed);
    app.onNewAlert = _newAlerts;
    _timer = Timer.periodic(_askEvery, (_) {
      if (_awaySince == null && (app.stage == Stage.home || app.stage == Stage.off)) unawaited(app.refresh());
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    app.removeListener(_changed);
    _timer?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      _awaySince = DateTime.now();
    } else if (state == AppLifecycleState.resumed) {
      final away = _awaySince;
      _awaySince = null;
      if (away == null) return;
      if (DateTime.now().difference(away) >= _lockAfter) {
        app.lock();
      } else if (app.stage == Stage.home) {
        unawaited(app.refresh());
      }
    }
  }

  /// PIN, login and "turned off" cover every open page.
  void _changed() {
    if (_stage == app.stage) return;
    _stage = app.stage;
    _nav.currentState?.popUntil((r) => r.isFirst);
  }

  void _newAlerts(List<TripAlert> alerts) {
    unawaited(phone.signal(Signal.alert));
    final nav = _nav.currentState;
    final one = alerts.first;
    _toast.currentState?.showSnackBar(
      SnackBar(
        duration: const Duration(seconds: 8),
        // Without this, a message with a button stays for ever: it covers the page, and the next messages wait.
        persist: false,
        content: Text(
          alerts.length == 1
              ? '${one.title}\n${one.body}'
              : ['${alerts.length} new alerts', for (final a in alerts.take(3)) a.title].join('\n'),
        ),
        // Not on the PIN page: nobody may open a page without the PIN.
        action: app.stage != Stage.home || nav == null || AlertsScreen.isOpen(nav)
            ? null
            : SnackBarAction(
                label: 'See',
                onPressed: () {
                  if (app.stage != Stage.home || AlertsScreen.isOpen(nav)) return;
                  nav.push(AlertsScreen.route());
                },
              ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => AppScope(
    state: app,
    child: ListenableBuilder(
      listenable: app,
      builder: (context, _) => MaterialApp(
        navigatorKey: _nav,
        scaffoldMessengerKey: _toast,
        title: app.company.name.isEmpty ? 'Driver app' : app.company.name,
        debugShowCheckedModeBanner: false,
        theme: theme(app.company.color),
        home: switch (app.stage) {
          Stage.loading => const Scaffold(body: Center(child: CircularProgressIndicator())),
          Stage.server => const ServerScreen(),
          Stage.login => const LoginScreen(),
          Stage.newPin => const PinScreen(key: ValueKey('new'), isNew: true),
          Stage.pin => const PinScreen(key: ValueKey('open'), isNew: false),
          Stage.off => const OffScreen(),
          Stage.home => const HomeScreen(),
        },
      ),
    ),
  );
}

/// The color of the company, big letters and big buttons.
ThemeData theme(int? color) {
  final brand = Color(color ?? 0xFF2563EB);
  // The letters that are easier to read on it. The same rule as on the website (textOn in src/lib/website.ts).
  final light = brand.computeLuminance() > 0.179;
  final onBrand = light ? Colors.black : Colors.white;
  // A light color cannot be read on white. Then the text uses a darker one.
  final seed = ColorScheme.fromSeed(seedColor: brand);
  final colors = seed.copyWith(
    primary: light ? seed.primary : brand,
    onPrimary: Colors.white,
    surface: const Color(0xFFF8FAFC),
  );
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(14));
  const size = Size(64, 54);
  const text = TextStyle(fontFamily: 'Roboto', fontSize: 17, fontWeight: FontWeight.w600);
  return ThemeData(
    colorScheme: colors,
    scaffoldBackgroundColor: colors.surface,
    textTheme: const TextTheme(
      bodyLarge: TextStyle(fontSize: 17),
      bodyMedium: TextStyle(fontSize: 16, height: 1.4),
    ),
    appBarTheme: AppBarTheme(backgroundColor: brand, foregroundColor: onBrand),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: size, shape: shape, textStyle: text),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: size,
        shape: shape,
        textStyle: text,
        backgroundColor: Colors.white,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
    ),
  );
}
