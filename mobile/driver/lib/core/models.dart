import 'api.dart';

/// The name, the logo and the color of the company. From Settings on the website.
class Company {
  const Company({this.name = '', this.logoUrl, this.color});

  factory Company.of(Json j) => Company(
    name: j['name'] as String? ?? '',
    logoUrl: j['logoUrl'] as String?,
    color: _color(j['brandColor'] as String?),
  );

  final String name;
  final String? logoUrl;
  final int? color;

  static int? _color(String? hex) {
    if (hex == null || !RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(hex)) return null;
    return 0xFF000000 | int.parse(hex.substring(1), radix: 16);
  }
}

/// The driver, and which features are on.
class Me {
  Me(this.json);

  final Json json;

  Json get _user => json['user'] as Json;
  String get id => _user['id'] as String;
  String get name => _user['name'] as String;
  Company get company => Company.of(json['branding'] as Json? ?? {});
  bool on(String feature) => (json['features'] as Json?)?[feature] == true;

  /// A manager can turn the app off on the website.
  bool get appOn => on('driver_app') && on('drivers');
}

/// The four scans of a driver. The names are the names on the server.
enum ScanStep {
  takeAtBranch('BRANCH_OUT'),
  giveAtAirport('AIRPORT_OUT'),
  takeAtAirport('AIRPORT_IN'),
  giveAtBranch('BRANCH_GIVEN');

  const ScanStep(this.server);

  final String server;

  static ScanStep of(String server) => values.firstWhere((s) => s.server == server);
}

class Box {
  Box(this.json);

  final Json json;

  String get code => json['code'] as String;

  /// A trip back: the sticker can still have the old code.
  String? get oldCode => json['oldCode'] as String?;
  int get number => json['box'] as int;
  String get label => '$code-$number';
  String get toBranchId => json['toBranchId'] as String;
  bool get lost => json['lost'] == true;

  static const _field = {
    ScanStep.takeAtBranch: 'taken',
    ScanStep.giveAtAirport: 'out',
    ScanStep.takeAtAirport: 'airport',
    ScanStep.giveAtBranch: 'given',
  };

  /// This exact scan was made.
  bool scanned(ScanStep s) => json[_field[s]] == true;

  /// This step is over for this box, also when a later scan was made and this one was forgotten.
  bool done(ScanStep s) => switch (s) {
    ScanStep.takeAtBranch => scanned(s) || scanned(ScanStep.giveAtAirport),
    ScanStep.giveAtAirport => scanned(s),
    ScanStep.takeAtAirport => scanned(s) || scanned(ScanStep.giveAtBranch) || json['branchIn'] == true,
    ScanStep.giveAtBranch => scanned(s) || json['branchIn'] == true,
  };

  void mark(ScanStep s) => json[_field[s]!] = true;
}

/// A pickup branch: here the driver gives the boxes.
class Stop {
  Stop(this.json);

  final Json json;

  String get id => json['id'] as String;
  String get name => json['name'] as String;
  String get address => json['address'] as String? ?? '';
  String get phone => json['phone'] as String? ?? '';
}

class Trip {
  Trip(this.json);

  final Json json;

  String get id => json['batchId'] as String;
  String get code => json['code'] as String;

  /// To the airport. If not: from the airport to the pickup branches.
  bool get toAirport => json['kind'] == 'OUT';

  /// One batch can be two trips of one driver: to the airport, and from the airport.
  String get key => '$id:${json['kind']}';
  bool get done => json['done'] == true;
  String get flight => json['flightNumber'] as String? ?? '';
  String get waybill => json['awbNumber'] as String? ?? '';
  bool get hasWaybillPhoto => json['awbPhotoUrl'] != null;
  Json get from => json['from'] as Json;
  String get toCity => json['toCity'] as String? ?? '';
  int get items => json['items'] as int;

  /// Items that can still have a damage report.
  Set<String> get openCodes => {...(json['codes'] as List).cast<String>()};

  late final List<Box> allBoxes = [for (final b in json['boxList'] as List? ?? []) Box(b as Json)];
  late final List<Stop> stops = [for (final s in json['stops'] as List? ?? []) Stop(s as Json)];

  /// The boxes that travel. A lost box is not counted.
  List<Box> boxes({String? stopId}) => [
    for (final b in allBoxes)
      if (!b.lost && (stopId == null || b.toBranchId == stopId)) b,
  ];

  int count(ScanStep s, {String? stopId}) => boxes(stopId: stopId).where((b) => b.done(s)).length;

  List<ScanStep> get steps => toAirport
      ? const [ScanStep.takeAtBranch, ScanStep.giveAtAirport]
      : const [ScanStep.takeAtAirport, ScanStep.giveAtBranch];
}

class TripAlert {
  TripAlert(this.json);

  final Json json;

  String get id => json['id'] as String;
  String get title => json['title'] as String;
  String get body => json['body'] as String? ?? '';
  String get level => json['level'] as String? ?? 'info';
  bool get read => json['read'] == true;
  DateTime get at => DateTime.parse(json['createdAt'] as String).toLocal();
}
