import 'package:material_ui/material_ui.dart';

import 'widgets.dart';

const _topics = [
  (
    'Boxes to the airport',
    '1. Open the trip. Press "Scan boxes" at step 1 and scan each box when you take it at the branch.\n'
        '2. At the airport, press "Scan boxes" at step 2 and scan each box when you give it.\n'
        '3. Add the air waybill: type the number and take a photo of the paper. Write the flight number there too, if it is missing or not right.',
  ),
  (
    'Boxes from the airport',
    '1. Open the trip. Press "Scan boxes" at step 1 and scan each box when you take it at the airport.\n'
        '2. At the branch, press "Scan boxes" and scan each box when you give it.',
  ),
  (
    'The sticker cannot be read',
    'Press "Type the code" and type the code under the square, like ADD-48213-1. The last number is the box number.',
  ),
  (
    'Red answer: STOP',
    'Do not take or give this box. Read the text on the screen. Put the box to the side and ask the branch.',
  ),
  (
    'No internet',
    'You can still scan, add the air waybill and report a problem. It stays on this phone and goes by itself when you have internet and open the app. Do not delete the app before that.',
  ),
  (
    'A problem on the way',
    'Open the trip and press "Report a problem". Choose: broken box, lost box, or I am late.',
  ),
  ('Forgot your PIN', 'Press "Forgot PIN" and log in with your password. Your scans stay on this phone.'),
  ('Lost phone', 'Call your branch manager at once. They can end your login.'),
];

class HelpScreen extends StatelessWidget {
  const HelpScreen({super.key});

  @override
  Widget build(BuildContext context) => AppPage(
    title: 'Help',
    children: [
      for (final (title, text) in _topics)
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 6),
              Text(text),
            ],
          ),
        ),
    ],
  );
}
