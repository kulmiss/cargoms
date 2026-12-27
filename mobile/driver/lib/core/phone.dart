import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:url_launcher/url_launcher.dart';

/// The parts of the phone the app uses: camera, calls. Tests put a pretend phone here.
PhoneTools phone = PhoneTools();

/// A sound and a vibration: the box is good, STOP, a new alert.
enum Signal { ok, no, alert }

class PhoneTools {
  static const _signals = MethodChannel('cargoms/signal');

  /// Made in MainActivity.kt, because the alert sound of Flutter is silent on Android.
  Future<void> signal(Signal s) async {
    try {
      await _signals.invokeMethod<void>(s.name);
    } on PlatformException catch (e) {
      debugPrint('No sound: $e');
    } on MissingPluginException catch (e) {
      debugPrint('No sound: $e');
    }
  }

  final _picker = ImagePicker();

  /// Takes one photo. Small enough for slow internet, big enough to read a paper. Null = the driver went back.
  Future<String?> takePhoto() async => (await _picker.pickImage(
    source: ImageSource.camera,
    maxWidth: 1600,
    maxHeight: 1600,
    imageQuality: 75,
  ))?.path;

  /// Cheap phones close the app while the camera is open. Then the photo comes here at the next start.
  Future<List<String>> lostPhotos() async => [
    for (final f in (await _picker.retrieveLostData()).files ?? const <XFile>[]) f.path,
  ];

  Future<void> call(String number) => launchUrl(Uri(scheme: 'tel', path: number.replaceAll(' ', '')));

  Widget scanner(void Function(String text) onCode) => CameraScanner(onCode: onCode);
}

class CameraScanner extends StatefulWidget {
  const CameraScanner({required this.onCode, super.key});

  final void Function(String text) onCode;

  @override
  State<CameraScanner> createState() => _CameraScannerState();
}

class _CameraScannerState extends State<CameraScanner> {
  final _camera = MobileScannerController(formats: const [BarcodeFormat.qrCode]);

  Future<void> _again() async {
    if (_camera.value.isStarting) return;
    try {
      await _camera.start();
    } on MobileScannerException {
      // The text stays on the screen.
    }
  }

  @override
  void dispose() {
    _camera.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      MobileScanner(
        controller: _camera,
        onDetect: (found) {
          for (final code in found.barcodes) {
            final text = code.rawValue;
            if (text != null) return widget.onCode(text);
          }
        },
        errorBuilder: (context, error) => Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                Text(
                  error.errorCode == MobileScannerErrorCode.permissionDenied
                      ? 'The app may not use the camera. Open the phone Settings, then Apps, then this app, then Permissions, and allow the camera. You can also type the code.'
                      : 'The camera does not work now. Please type the code.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white),
                ),
                const SizedBox(height: 8),
                // The camera does not start by itself after the driver allowed it in the phone Settings.
                FilledButton(onPressed: _again, child: const Text('Try the camera again')),
              ],
            ),
          ),
        ),
      ),
      Positioned(
        right: 8,
        bottom: 8,
        child: ValueListenableBuilder(
          valueListenable: _camera,
          builder: (_, state, _) => state.torchState == TorchState.unavailable
              ? const SizedBox()
              : IconButton.filled(
                  tooltip: 'Light',
                  icon: Icon(state.torchState == TorchState.on ? Icons.flash_on : Icons.flash_off),
                  onPressed: _camera.toggleTorch,
                ),
        ),
      ),
    ],
  );
}
