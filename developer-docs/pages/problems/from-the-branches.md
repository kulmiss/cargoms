# Questions from the branches

These are not bugs. The system does this on purpose. Here is what to answer, and where the rule is.

## Shipments and pick up

| They say | The reason | What to do |
| --- | --- | --- |
| "I cannot change this item" | It is in a batch that left | Nothing can change now. Ask the owner about a return |
| "I cannot cancel" | Only a manager can, and only before it leaves | Ask the manager |
| "The price changed when I pressed Save" | The owner changed the price or VAT while the form was open | Look at the new price, tell the customer, save again |
| "The item is here, but not ready" | Not all boxes were scanned with "In at branch" | Scan the missing box, or mark it as lost |
| "The receiver got no message" | See the page Messages. Wrong number, or no money at Twilio | Fix the phone number, then "Send again" |
| "I cannot give the item out" | Not paid, wrong branch, or no ID check | The gray button says what is missing |

## Money

| They say | The reason | What to do |
| --- | --- | --- |
| "The money check shows a difference" | A payment or a refund of the day is not counted | Compare the lines. A refund is a minus |
| "I cannot take this payment" | It is in the money of another country | The receiver pays at the pickup branch |
| "I cannot change yesterday" | The day is confirmed and locked | The owner sees the difference. It stays as it is |
| "Where is Money out for yesterday?" | Money out is always for today | Write it today, with a note |
| "The customer wants the money back" | Only the owner decides | "Refunds and returns", ask |

## Scanning

| They say | The reason | What to do |
| --- | --- | --- |
| "STOP, wrong box" | It goes to another branch, or it was cancelled | Put it to the side. Search for the code |
| "You scanned this box before" | It is scanned already | All good |
| "The scanner writes nothing" | The cursor is not in the box, or the scanner has another keyboard | Click in the box. Set the scanner to English (US) |
| "The camera is black" | The browser may not use the camera | Allow it in the settings of the browser |

## Login

| They say | The reason | What to do |
| --- | --- | --- |
| "My account is locked" | 5 wrong passwords | Wait one hour, or a manager unlocks it |
| "It logs me out" | Auto logout after 30 minutes without work | The owner can change the time in Settings |
| "A page is not in my menu" | No right, or the feature is off | Look at the role and at Feature Switches |
| "It asks for a 6-digit code" | The role sees all branches | This is needed. Set up the authenticator app |

## Drivers

| They say | The reason | What to do |
| --- | --- | --- |
| "I have no trips" | Nobody picked this driver for the batch, or the batch for the way back has not left yet | The manager opens the batch and picks the driver |
| "The app says it is turned off" | The switch "Driver app" is off | The super admin turns it on. Nothing on the phone is lost |
| "My scans are not there" | They wait on the phone | Open the app with internet |
| "The phone does not ring" | See [Alerts on the phone](/driver-app/push) | |

::: tip A question that comes three times is a bug
Not in the code, but on the screen. Make the words better, or add it to the Help page.
:::
