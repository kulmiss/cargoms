import 'dart:typed_data';

import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../core/app_state.dart';

const okGreen = Color(0xFF15803D);
const stopRed = Color(0xFFB91C1C);
const waitAmber = Color(0xFF92400E);
const infoBlue = Color(0xFF1D4ED8);

/// Gives the app state to every screen.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({required AppState state, required super.child, super.key}) : super(notifier: state);

  static AppState of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  /// Without listening: for buttons.
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}

/// A colored box with a short text.
class Note extends StatelessWidget {
  const Note(this.text, {this.color = infoBlue, this.icon = Icons.info_outline, this.onTap, super.key});

  const Note.problem(this.text, {this.onTap, super.key}) : color = stopRed, icon = Icons.error_outline;
  const Note.wait(this.text, {this.onTap, super.key}) : color = waitAmber, icon = Icons.schedule;

  final String text;
  final Color color;
  final IconData icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Material(
      color: Color.alphaBlend(color.withValues(alpha: 0.10), Colors.white),
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Icon(icon, color: color),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  text,
                  style: TextStyle(color: color, fontWeight: FontWeight.w600),
                ),
              ),
              if (onTap != null) Icon(Icons.chevron_right, color: color),
            ],
          ),
        ),
      ),
    ),
  );
}

/// A big button. It shows a circle while it works, and cannot be pressed two times.
class BigButton extends StatefulWidget {
  const BigButton(this.text, {required this.onPressed, this.icon, this.second = false, super.key});

  final String text;
  final IconData? icon;
  final Future<void> Function()? onPressed;

  /// The less important button.
  final bool second;

  @override
  State<BigButton> createState() => _BigButtonState();
}

class _BigButtonState extends State<BigButton> {
  bool _busy = false;

  Future<void> _run() async {
    setState(() => _busy = true);
    try {
      await widget.onPressed!();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final press = widget.onPressed == null || _busy ? null : _run;
    final icon = _busy
        ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.5))
        : widget.icon == null
        ? null
        : Icon(widget.icon);
    final label = Text(widget.text, textAlign: TextAlign.center);
    return SizedBox(
      width: double.infinity,
      child: widget.second
          ? OutlinedButton.icon(onPressed: press, icon: icon, label: label)
          : FilledButton.icon(onPressed: press, icon: icon, label: label),
    );
  }
}

/// The logo and the name of the company.
class CompanyHead extends StatelessWidget {
  const CompanyHead({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final colors = Theme.of(context).colorScheme;
    final name = app.company.name;
    final first = Container(
      width: 72,
      height: 72,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: colors.primary, borderRadius: BorderRadius.circular(18)),
      child: name.isEmpty
          ? Icon(Icons.local_shipping, color: colors.onPrimary, size: 38)
          : Text(
              name.characters.first.toUpperCase(),
              style: TextStyle(color: colors.onPrimary, fontSize: 34, fontWeight: FontWeight.bold),
            ),
    );
    return Column(
      children: [
        app.logo == null ? first : SizedBox(height: 72, child: Logo(app.logo!, instead: first)),
        const SizedBox(height: 14),
        Text(
          name.isEmpty ? 'Driver app' : name,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
        ),
        if (name.isNotEmpty) Text('Driver app', style: TextStyle(color: colors.onSurfaceVariant)),
      ],
    );
  }
}

class Logo extends StatelessWidget {
  const Logo(this.bytes, {required this.instead, super.key});

  final List<int> bytes;
  final Widget instead;

  @override
  Widget build(BuildContext context) {
    final data = Uint8List.fromList(bytes);
    final isSvg = String.fromCharCodes(data.take(300)).contains(RegExp('<svg|<[?]xml'));
    return isSvg
        ? SvgPicture.memory(data, errorBuilder: (_, _, _) => instead)
        : Image.memory(data, cacheHeight: 216, errorBuilder: (_, _, _) => instead);
  }
}

/// White card with a line around it.
class Panel extends StatelessWidget {
  const Panel({required this.child, this.onTap, super.key});

  final Widget child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Padding(padding: const EdgeInsets.all(16), child: child),
    ),
  );
}

/// "3 of 8 boxes" with a bar.
class Progress extends StatelessWidget {
  const Progress(this.text, this.done, this.all, {super.key});

  final String text;
  final int done;
  final int all;

  @override
  Widget build(BuildContext context) {
    final full = all > 0 && done >= all;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(text)),
            Text('$done of $all', style: const TextStyle(fontWeight: FontWeight.bold)),
            if (full)
              const Padding(
                padding: EdgeInsets.only(left: 6),
                child: Icon(Icons.check_circle, color: okGreen, size: 20, semanticLabel: 'Done'),
              ),
          ],
        ),
        const SizedBox(height: 6),
        LinearProgressIndicator(
          value: all == 0 ? 0 : done / all,
          minHeight: 8,
          borderRadius: BorderRadius.circular(8),
          color: full ? okGreen : null,
        ),
      ],
    );
  }
}

/// A page that scrolls, with space at the sides. Good for small phones and big letters.
class AppPage extends StatelessWidget {
  const AppPage({required this.children, this.title, this.actions, this.onRefresh, this.gap = 14, super.key});

  final String? title;
  final List<Widget>? actions;
  final List<Widget> children;
  final Future<void> Function()? onRefresh;
  final double gap;

  @override
  Widget build(BuildContext context) {
    final list = ListView.separated(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      physics: const AlwaysScrollableScrollPhysics(),
      itemCount: children.length,
      itemBuilder: (_, i) => children[i],
      separatorBuilder: (_, _) => SizedBox(height: gap),
    );
    return Scaffold(
      appBar: title == null ? null : AppBar(title: Text(title!), actions: actions),
      body: SafeArea(
        child: onRefresh == null ? list : RefreshIndicator(onRefresh: onRefresh!, child: list),
      ),
    );
  }
}

/// Yes or no. True = yes.
Future<bool> ask(
  BuildContext context, {
  required String title,
  required String text,
  required String yes,
  String no = 'Go back',
}) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(text),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: Text(no)),
          TextButton(onPressed: () => Navigator.pop(context, true), child: Text(yes)),
        ],
      ),
    ) ??
    false;

/// "now", "5 minutes ago", "3 hours ago", "2 days ago".
String ago(DateTime at) {
  final d = DateTime.now().difference(at);
  String n(int n, String word) => '$n $word${n == 1 ? '' : 's'} ago';
  if (d.inMinutes < 1) return 'now';
  if (d.inHours < 1) return n(d.inMinutes, 'minute');
  if (d.inDays < 1) return n(d.inHours, 'hour');
  return n(d.inDays, 'day');
}

String boxes(int n) => n == 1 ? '1 box' : '$n boxes';
