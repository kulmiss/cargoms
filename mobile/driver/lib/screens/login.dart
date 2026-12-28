import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app_state.dart';
import '../core/pin.dart';
import 'widgets.dart';

const _strange = 'Something went wrong. Please try again.';

/// Only when the app file was made without an address.
class ServerScreen extends StatefulWidget {
  const ServerScreen({super.key});

  @override
  State<ServerScreen> createState() => _ServerScreenState();
}

class _ServerScreenState extends State<ServerScreen> {
  final _address = TextEditingController();
  String? _error;

  @override
  void initState() {
    super.initState();
    _address.text = AppScope.read(context).lastServer;
  }

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _next() async {
    setState(() => _error = null);
    try {
      await AppScope.read(context).setServer(_address.text);
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (e) {
      debugPrint('Address: $e');
      if (mounted) setState(() => _error = _strange);
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
    children: [
      const SizedBox(height: 24),
      const CompanyHead(),
      const Text('Type the web address of your company. Your manager can give it to you.'),
      TextField(
        controller: _address,
        keyboardType: TextInputType.url,
        autocorrect: false,
        decoration: const InputDecoration(labelText: 'Web address', hintText: 'cargo.example.com'),
        onSubmitted: (_) => _next(),
      ),
      if (_error != null) Note.problem(_error!),
      BigButton('Next', onPressed: _next),
    ],
  );
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _code = TextEditingController();
  bool _show = false;
  String? _ticket;
  String? _error;

  @override
  void initState() {
    super.initState();
    _phone.text = AppScope.read(context).lastPhone;
  }

  @override
  void dispose() {
    _phone.dispose();
    _password.dispose();
    _code.dispose();
    super.dispose();
  }

  bool _running = false;

  Future<void> _run(Future<void> Function() job) async {
    if (_running) return; // the keyboard and the button at the same moment
    _running = true;
    FocusScope.of(context).unfocus();
    setState(() => _error = null);
    try {
      await job();
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (e) {
      debugPrint('Login: $e');
      if (mounted) setState(() => _error = _strange);
    } finally {
      _running = false;
    }
  }

  Future<void> _login() => _run(() async {
    if (_phone.text.trim().isEmpty) throw const ApiError(400, 'Please type your phone number.');
    if (_password.text.isEmpty) throw const ApiError(400, 'Please type your password.');
    final ticket = await AppScope.read(context).login(_phone.text, _password.text);
    if (mounted) setState(() => _ticket = ticket);
  });

  Future<void> _sendCode() => _run(() => AppScope.read(context).loginCode(_ticket!, _code.text));

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return AppPage(
      children: [
        const SizedBox(height: 24),
        const CompanyHead(),
        if (app.loginNote != null && _error == null) Note(app.loginNote!),
        if (_ticket == null) ...[
          const Text('Log in with the same phone number and password as on the website.'),
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            autofillHints: const [AutofillHints.telephoneNumber],
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(labelText: 'Phone number', hintText: '0911223344'),
          ),
          TextField(
            controller: _password,
            obscureText: !_show,
            autocorrect: false,
            enableSuggestions: false,
            autofillHints: const [AutofillHints.password],
            decoration: InputDecoration(
              labelText: 'Password',
              suffixIcon: IconButton(
                tooltip: _show ? 'Hide password' : 'Show password',
                icon: Icon(_show ? Icons.visibility_off : Icons.visibility),
                onPressed: () => setState(() => _show = !_show),
              ),
            ),
            onSubmitted: (_) => _login(),
          ),
          if (_error != null) Note.problem(_error!),
          BigButton('Log in', onPressed: _login),
          const Text('Forgot your password? Ask your branch manager.', textAlign: TextAlign.center),
          if (app.fixedServer.isEmpty)
            TextButton(onPressed: app.changeServer, child: const Text('Change the web address')),
        ] else ...[
          const Text('Type the 6-digit code from your authenticator app.'),
          TextField(
            controller: _code,
            keyboardType: TextInputType.number,
            autofocus: true,
            decoration: const InputDecoration(labelText: 'Code'),
            onSubmitted: (_) => _sendCode(),
          ),
          if (_error != null) Note.problem(_error!),
          BigButton('Log in', onPressed: _sendCode),
          TextButton(
            onPressed: () => setState(() {
              _ticket = _error = null;
              _code.clear();
            }),
            child: const Text('Go back'),
          ),
        ],
      ],
    );
  }
}

/// Four dots and big number buttons.
class PinScreen extends StatefulWidget {
  const PinScreen({required this.isNew, super.key});

  /// True: choose a new PIN. False: open the app with the PIN.
  final bool isNew;

  @override
  State<PinScreen> createState() => _PinScreenState();
}

class _PinScreenState extends State<PinScreen> {
  String _typed = '';
  String? _first;
  String? _error;
  bool _busy = false;

  Future<void> _add(String digit) async {
    if (_busy || _typed.length >= Pin.length) return;
    HapticFeedback.selectionClick();
    setState(() {
      _typed += digit;
      _error = null;
    });
    if (_typed.length < Pin.length) return;
    final app = AppScope.read(context);
    final typed = _typed;
    _busy = true;
    await Future<void>.delayed(const Duration(milliseconds: 120)); // so the last dot is seen
    String? error;
    try {
      error = await _check(app, typed);
    } catch (e) {
      debugPrint('PIN: $e');
      error = 'This phone could not save or read the PIN. Please try again.';
    }
    _busy = false;
    if (!mounted) return;
    if (error != null) HapticFeedback.heavyImpact();
    setState(() {
      _typed = '';
      _error = error;
    });
  }

  /// Null = good. If not: what is wrong.
  Future<String?> _check(AppState app, String typed) async {
    String? error;
    if (!widget.isNew) {
      final left = await app.openWithPin(typed);
      if (left != null) error = 'Wrong PIN. You can try $left more ${left == 1 ? 'time' : 'times'}.';
    } else if (_first == null) {
      if (Pin.tooEasy(typed)) {
        error = 'This PIN is too easy to guess. Please choose another one.';
      } else {
        _first = typed;
      }
    } else if (_first != typed) {
      _first = null;
      error = 'The two PINs are not the same. Please start again.';
    } else {
      await app.savePin(typed);
    }
    return error;
  }

  Future<void> _forgot() async {
    final yes = await ask(
      context,
      title: 'Forgot your PIN?',
      text: 'You log in with your password again. Then you choose a new PIN. Your scans stay on this phone.',
      yes: 'Log in again',
    );
    if (yes && mounted) await AppScope.read(context).forgotPin();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final colors = Theme.of(context).colorScheme;
    // A short phone: all numbers must fit on the screen, so the logo makes room.
    final short = MediaQuery.sizeOf(context).height < 700;
    final title = !widget.isNew
        ? 'Hello ${app.me?.name.split(' ').first ?? ''}. Type your PIN'
        : _first == null
        ? 'Choose a PIN with 4 numbers'
        : 'Type the same PIN again';
    Widget key(String digit) => Padding(
      padding: const EdgeInsets.all(6),
      child: TextButton(
        style: TextButton.styleFrom(
          minimumSize: Size(80, short ? 56 : 64),
          backgroundColor: colors.surfaceContainerHighest,
          foregroundColor: colors.onSurface,
          textStyle: const TextStyle(fontFamily: 'Roboto', fontSize: 26, fontWeight: FontWeight.w600),
        ),
        onPressed: () => _add(digit),
        child: Text(digit),
      ),
    );
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                if (!short) const CompanyHead(),
                if (short)
                  Text(
                    app.company.name,
                    style: Theme.of(context).textTheme.titleLarge,
                    textAlign: TextAlign.center,
                  ),
                SizedBox(height: short ? 8 : 20),
                Text(title, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleMedium),
                if (widget.isNew && _first == null)
                  const Padding(
                    padding: EdgeInsets.only(top: 4),
                    child: Text('You use it each time you open the app.', textAlign: TextAlign.center),
                  ),
                SizedBox(height: short ? 4 : 16),
                Semantics(
                  label: '${_typed.length} of 4 numbers typed',
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      for (var i = 0; i < Pin.length; i++)
                        Container(
                          width: 18,
                          height: 18,
                          margin: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: i < _typed.length ? colors.primary : null,
                            border: Border.all(color: colors.primary, width: 2),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                if (_error != null) Note.problem(_error!),
                const SizedBox(height: 8),
                for (final row in ['123', '456', '789'])
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [for (final d in row.split('')) key(d)],
                  ),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const SizedBox(width: 92),
                    key('0'),
                    SizedBox(
                      width: 92,
                      height: 64,
                      child: IconButton(
                        tooltip: 'Delete the last number',
                        icon: const Icon(Icons.backspace_outlined),
                        onPressed: _typed.isEmpty || _busy
                            ? null
                            : () => setState(() => _typed = _typed.substring(0, _typed.length - 1)),
                      ),
                    ),
                  ],
                ),
                if (!widget.isNew) TextButton(onPressed: _forgot, child: const Text('Forgot PIN')),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A manager turned the app off on the website.
class OffScreen extends StatelessWidget {
  const OffScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return AppPage(
      onRefresh: app.refresh,
      children: [
        const SizedBox(height: 24),
        const CompanyHead(),
        const Note(
          'The driver app is turned off now. Please use the website, or ask your manager.',
          icon: Icons.power_settings_new,
        ),
        if (app.waitingCount > 0) const Text('What you did without internet is safe on this phone.'),
        BigButton('Try again', onPressed: app.refresh),
        BigButton('Log out', second: true, onPressed: app.logout),
      ],
    );
  }
}
