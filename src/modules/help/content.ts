// The Help guide. Very easy English: short sentences, common words.
// Each topic says who sees it. "General" topics are for everyone.
// The other topics show only if the worker's role has the permission (and the feature is ON).

import { companyName } from "@/lib/company";

export type HelpBlock =
  | { p: string } // a short paragraph
  | { steps: string[] } // numbered steps
  | { list: string[] } // a list with dots
  | { words: [string, string][] } // word and what it means
  | { tip: string } // green box: a good idea
  | { warn: string }; // yellow box: be careful

export type HelpWho = {
  /** Show if the worker has ANY of these permissions. Empty = everyone. */
  perm?: string[];
  /** Show only if this feature is ON. */
  feature?: string;
  /** Show only to the owner and the super admin. */
  ownerOnly?: boolean;
};

export type HelpTopic = HelpWho & {
  id: string;
  title: string;
  /** Short line under the title. */
  sub: string;
  part: "general" | "role";
  /** A page to open, shown as a button. */
  page?: { href: string; label: string };
  blocks: HelpBlock[];
};

export const HELP_TOPICS: HelpTopic[] = [
  // ------------------------------------------------------------------ GENERAL
  {
    id: "what",
    part: "general",
    title: "What is {{company}}?",
    sub: "The idea in one minute, and the words we use.",
    blocks: [
      { p: "{{company}} helps us send boxes from one city to another city by plane." },
      {
        p: "A customer brings boxes to a branch. We save them in the system. We put them on a flight. At the other city, the receiver picks them up.",
      },
      { p: "Here are the words you will see:" },
      {
        words: [
          ["Shipment (item)", "All the boxes one sender sends to one receiver at one time."],
          ["Code", "The number of a shipment, like ADD-48213. The first letters are the city."],
          ["Box code", "The number of one box, like ADD-48213-1 (box 1 of that shipment)."],
          [
            "Sticker",
            "A paper with a QR code. We put one on each box. A QR code is a square picture that a phone or scanner can read.",
          ],
          [
            "Scan",
            "Read the sticker with the phone camera or a scanner. A scanner is a small machine that reads codes.",
          ],
          ["Flight batch", "A group of shipments that go on one flight to one city."],
          ["Air waybill", "The paper the airline gives for a batch. It has a number, like 071-12345675."],
          ["Sending branch", "The branch where the sender brings the boxes."],
          ["Pickup branch", "The branch where the receiver takes the boxes."],
        ],
      },
    ],
  },
  {
    id: "login",
    part: "general",
    title: "Log in and log out",
    sub: "Phone number, password, and what to do if you are locked.",
    blocks: [
      { steps: ["Open the {{company}} website.", "Type your phone number and your password.", 'Press "Log in".'] },
      { p: "To see the password you typed, press the eye button in the password box." },
      { p: 'To log out: press your name at the top right. Then press "Log out".' },
      {
        p: "If you do not use the system for a while, it logs you out by itself. This keeps your account safe. Just log in again.",
      },
      {
        warn: "If you type a wrong password too many times (normally 5), your account is locked for a while (normally 1 hour). Then it opens by itself. Your manager can also unlock it.",
      },
      { p: "Forgot your password?" },
      {
        steps: [
          'On the login page, press "Forgot password?".',
          'Type your phone number. Press "Send me a code".',
          "You get a code by SMS. It works for 15 minutes.",
          'Type the code and your new password. Press "Save new password".',
        ],
      },
      { p: '"Customer? Track a shipment" on the login page is for customers. They can see where their boxes are.' },
      { warn: "Never tell your password to anyone. Not even to your manager. Every action is saved with your name." },
    ],
  },
  {
    id: "password",
    part: "general",
    title: "Change my password",
    sub: "Make a new password yourself.",
    blocks: [
      {
        steps: [
          "Press your name at the top right.",
          'Press "Change my password".',
          "Type your password now, then your new password (at least 6 letters or numbers).",
          'Press "Save".',
        ],
      },
      { p: "After this, your other phones and computers are logged out. The one you use now stays logged in." },
    ],
  },
  {
    id: "find-way",
    part: "general",
    title: "Find your way",
    sub: "The menu, search, alerts, and light or dark.",
    blocks: [
      {
        list: [
          'Menu: on the left side. On a phone, the pages you use most are at the bottom. "Menu" there opens a big button for every page. You only see the pages your role may use.',
          'Small menu: press the "Make the menu small or big" button to show icons only. Press it again to show the full menu.',
          "Search: press the search box at the top, or press Ctrl and K together. Type a page name, a code (ADD-48213), a phone or a name.",
          'Bell: shows your alerts. An alert is a short warning or news, like "an item is late". Red means danger, yellow means warning, blue means news.',
          "Sun or moon button: change the screen to light or dark.",
          'Home: the first page. "To do now" shows what waits for you, with a button for each job. Under it are the most important numbers of today.',
          "Lists: your search and filters stay when you press Back. Press the page name in the menu to start with a clean list.",
        ],
      },
      {
        tip: "On a computer you can use keys. Hold Alt and press: N new shipment, S shipments, P pick up, C scan, B flight batches, I coming to my branch, H home. (Only if shortcuts are turned on.)",
      },
    ],
  },
  {
    id: "phone-app",
    part: "general",
    title: "Put {{company}} on your phone",
    sub: "Open it like an app, with its own picture and the full screen.",
    blocks: [
      { p: "You do not need an app store. It is the same system, with the same login." },
      { p: "Android phone (Chrome):" },
      {
        steps: [
          "Open {{company}} and log in.",
          'Press "Menu". Go to the end.',
          'Press "Put {{company}} on this phone".',
        ],
      },
      { p: "iPhone (Safari):" },
      {
        steps: ["Open {{company}}.", "Press the Share button (a square with an arrow).", 'Press "Add to Home Screen".'],
      },
      {
        tip: 'You do not see the button on Android? Open the menu of Chrome (3 dots) and press "Add to Home screen" or "Install app".',
      },
      { warn: "It still needs the internet." },
    ],
  },
  {
    id: "lists",
    part: "general",
    title: "Lists and tables",
    sub: "Search, filters, pages and columns.",
    blocks: [
      { p: "Many pages show a list (a table). All lists work the same way:" },
      {
        list: [
          "Search box: type a code, phone or name. The list changes as you type. It looks in all pages of the list, not only the page you see.",
          'Filter: press "Filter" to show only some rows, for example only one branch or some dates. Press "Clear all filters" to see all again.',
          "Sort: press the name at the top of a column to sort by it. Press again to turn the order around.",
          'Pages: long lists come one page at a time. At the bottom you see, for example, "Showing 1 to 25 of 754". Press the Next arrow or a page number to see more.',
          "Rows: choose how many rows you see on one page.",
          'Columns: press "Columns" to hide or show columns.',
          "Click a row to open it and see all the details.",
        ],
      },
      {
        p: "On a phone, each row is short, so you see more of them. Tap a row to see everything. The small buttons next to the search box are Filter and Sort.",
      },
    ],
  },
  {
    id: "steps",
    part: "general",
    title: "The steps of a shipment",
    sub: "What each status means.",
    blocks: [
      { p: "Every shipment moves through these steps. The step is called the status." },
      {
        words: [
          ["Saved", "Saved at the sending branch. Not in a flight batch yet."],
          ["In batch", "Put in a flight batch. Still at the branch."],
          ["At airport", "Given to the airline at the airport."],
          ["Arrived", "Arrived at the other airport. On the way to the pickup branch."],
          ["Ready", "At the pickup branch. The receiver can pick it up."],
          ["Picked up", "Given to the receiver. Finished."],
          ["Cancelled", "Stopped by the branch. It does not travel."],
          ["Returned", "Given back to the sender, or on its way back with a new code. Open it to see the new code."],
        ],
      },
      { p: "Two red warnings can show too:" },
      {
        list: [
          '"Late": the item is slower than normal on its route.',
          '"Not picked up": the item has waited at the pickup branch too many days.',
        ],
      },
    ],
  },
  {
    id: "customer-messages",
    part: "general",
    feature: "messages",
    title: "Messages the customers get",
    sub: "SMS and WhatsApp that the system sends by itself.",
    blocks: [
      { p: "The system sends short messages to customers by itself. You do not need to call them." },
      {
        list: [
          "When the shipment is saved: the sender and the receiver get the code.",
          'When all boxes are at the pickup branch: the receiver gets "ready to pick up".',
          "When the receiver picks it up: the sender is told.",
          "When an item goes back: the sender gets the new code.",
          "When the item waits too long: the receiver gets one reminder. This is only sent if the owner turned it on.",
        ],
      },
      { p: "WhatsApp is tried first. If it does not work, an SMS is sent." },
      { p: "Customers can type the code on the tracking page of our website to see where their boxes are." },
    ],
  },
  {
    id: "problems",
    part: "general",
    title: "When something goes wrong",
    sub: "Messages you may see, and who to ask.",
    blocks: [
      {
        list: [
          '"You are not allowed to open this page": your role cannot use this page. If you need it, ask your manager.',
          '"This part of the system is turned off": the super admin turned this part off. Ask them to turn it on.',
          "A red message after you press a button: read it. It tells you what to fix. Nothing was saved.",
          "The page does not load: check your internet. Then press the reload button of your browser.",
        ],
      },
      { tip: "Still stuck? Ask your branch manager. Tell them the page, the code, and the words of the message." },
    ],
  },

  // ------------------------------------------------------------------ TWO-STEP LOGIN
  {
    id: "two-step",
    part: "role",
    ownerOnly: true,
    title: "Two-step login",
    sub: "The owner, the super admin and every role that sees all branches need a second code to log in.",
    blocks: [
      {
        p: "Your account can do a lot, so it needs a second check. After your password, you type a 6-digit code from an app on your phone.",
      },
      { p: "The first time:" },
      {
        steps: [
          "On your phone, get a free authenticator app (for example Google Authenticator or Microsoft Authenticator).",
          "Log in with your phone number and password.",
          "In the app, add a new account and scan the picture on the screen.",
          'Type the 6-digit code that the app shows. Press "Continue".',
          'You see 10 backup codes. Write them on paper and keep them safe. Each one works only once. Press "I saved them. Continue".',
        ],
      },
      { p: "Every next time: type your password, then the 6-digit code from the app." },
      {
        warn: "Lost your phone? Log in with one of your backup codes. Then ask the super admin to reset your authenticator app on the Workers page.",
      },
    ],
  },

  // ------------------------------------------------------------------ COUNTER WORK
  {
    id: "new-shipment",
    part: "role",
    perm: ["shipments.create"],
    title: "Save a new shipment",
    sub: "When a sender brings boxes to the counter.",
    page: { href: "/shipments/new", label: "Open New shipment" },
    blocks: [
      {
        steps: [
          'Press the blue "New shipment" button at the top of the menu.',
          "Where to: press the pickup city, then pick the pickup branch.",
          "Sender: type the phone number. If we know this customer, the name fills in by itself. Check the name.",
          "Receiver: type the phone number and the full name. The name must match the receiver's ID card. Did this sender send before? Then you see the last receivers. Press one to fill it in.",
          'Boxes: for each box, pick the type (category) and write what is inside, like "clothes, shoes". Type the weight if the price is per kg. Type the value (what it is worth).',
          'More boxes? Press "Add box". To remove a box, press the bin button.',
          'Payment: pick "Sender pays now" or "Receiver pays at pickup".',
          "Check the price: on the right side, or at the bottom of a phone.",
          'Press "Save shipment".',
        ],
      },
      { p: "After saving, you see the code in big letters. Then:" },
      {
        steps: [
          'Quicker on a computer: press "Save and print" and not "Save shipment". Then the print window opens by itself.',
          'Press "Print receipt and stickers". The receipt comes first, then one sticker for each box.',
          "Give the receipt to the sender. Put one sticker on each box. Each box has its own sticker.",
          'Press "New shipment" for the next customer.',
        ],
      },
      {
        warn: 'A yellow warning can show, like "may be a forbidden item" or "over the max weight". Read it and check the box. You can still save, but the warning is kept with the shipment.',
      },
      {
        p: 'The first time on a computer: press "Print receipt". Pick "Label printer" or "A4 paper" at the top. This computer remembers it.',
      },
      {
        tip: 'The same sender sends the same thing again? Open the old shipment and press "Copy to a new shipment". Check it, then save.',
      },
      { tip: "On a computer: Alt + A adds a box. Ctrl + Enter saves." },
    ],
  },
  {
    id: "money-at-counter",
    part: "role",
    perm: ["shipments.create", "payments.take"],
    title: "Money at the counter",
    sub: "Who pays, which money, and payment photos.",
    blocks: [
      {
        list: [
          "Sender pays now: take the money now. The money type is the money of the sending country.",
          "Receiver pays at pickup: take no money now. The pickup branch takes it. The money type is the money of the pickup country.",
          "How does the customer pay? Pick Cash, Mobile money or Bank transfer.",
          'Mobile money and bank transfer need a photo of the payment proof. Press "Take photo" and take a picture of the customer\'s message or paper.',
        ],
      },
      {
        p: 'A branch can only take money in the money of its own country. If the shipment is in another money, you do not see "Take payment". The other branch takes it.',
      },
      { p: 'If the sender did not pay yet, open the shipment and press "Take payment".' },
      { p: "If an item must go back to the sender, do not take money for it. The system does not allow it." },
      {
        warn: "Count the money in front of the customer. At the end of the day, the manager checks that your money matches the system.",
      },
    ],
  },
  {
    id: "discount",
    part: "role",
    perm: ["shipments.discount"],
    title: "Give a discount",
    sub: "Make the price lower for a customer.",
    blocks: [
      {
        steps: [
          'In New shipment, find "Discount" under Payment.',
          "Type the amount to take off the price.",
          'Write the reason, like "good customer".',
        ],
      },
      { p: "Every discount and its reason are saved and can be checked." },
    ],
  },
  {
    id: "loyalty-counter",
    part: "role",
    perm: ["shipments.create"],
    title: "Loyalty discount at the counter",
    sub: "Customers who send many shipments get a discount.",
    blocks: [
      {
        p: "When you type the sender's phone, you see how many shipments this customer has sent, and which number this one is. A small star badge shows the count.",
      },
      {
        p: 'Every 10th shipment (or another number in the settings) gets a discount. The price goes down by itself. You see "Loyalty discount" in green.',
      },
      {
        p: 'If it is not ready yet, you see "After this one, 2 more shipments to get 10% off". You can tell the customer.',
      },
      { p: "Only the sender counts, in all branches. Cancelled shipments do not count." },
      {
        warn: 'If you see "Please check the price and save again", the discount changed a moment ago. Look at the new price, tell the customer, and press Save again.',
      },
    ],
  },
  {
    id: "loyalty-remove",
    part: "role",
    perm: ["loyalty.remove"],
    title: "Remove a loyalty discount",
    sub: "Set the loyalty discount to 0 for one shipment.",
    blocks: [
      {
        steps: [
          'In New shipment, the green "Loyalty discount" box shows under the sender.',
          'Tick "Remove the loyalty discount".',
          "Write the reason.",
        ],
      },
      { p: "The discount is not lost. The customer's next shipment gets it." },
      { p: "Every removed discount and its reason are saved. They show in the Loyalty discounts report." },
    ],
  },
  {
    id: "loyalty-setup",
    part: "role",
    perm: ["settings.manage"],
    title: "Set up loyalty rewards",
    sub: "Pick how often customers get a discount, and the levels.",
    blocks: [
      {
        steps: [
          "Go to Settings, then Loyalty.",
          'Turn on "Loyalty rewards".',
          'Type "Every how many shipments", like 10.',
          "Add levels. Each level has a name, the shipment it starts at, a discount (1% to 50%) and a badge color.",
          'Press "Save loyalty".',
        ],
      },
      {
        p: "Example: Bronze from 1 (10%), Silver from 50 (15%), Gold from 100 (20%). A customer's 60th shipment gets 15% off.",
      },
      {
        p: "When loyalty is off, shipments are not counted and no discount is given. Changes are used for new shipments only.",
      },
      {
        p: 'Reports, then "Loyalty discounts", shows every discount given or removed. The daily money check shows the loyalty discounts of the day.',
      },
    ],
  },
  {
    id: "find-shipment",
    part: "role",
    perm: ["shipments.view"],
    title: "Find a shipment",
    sub: "Search, see the details, print again.",
    page: { href: "/shipments", label: "Open Shipments" },
    blocks: [
      {
        steps: [
          'Open "Shipments" in the menu.',
          'Pick a tab: "Sent from my branch" or "Coming to my branch".',
          "Type a code, phone or name in the search box.",
          "Click the row to open it.",
        ],
      },
      {
        p: "In the details you see: sender and receiver, every box, the price, the payments, the history (every scan), and the messages sent.",
      },
      {
        list: [
          '"Receipt" and "Stickers": print them again.',
          '"Not paid only" in the filter: see items that still need money.',
          '"Board" button at the top: see the items as cards in columns, one column for each step. It shows what needs work now.',
        ],
      },
    ],
  },
  {
    id: "change-shipment",
    part: "role",
    perm: ["shipments.edit"],
    title: "Change a shipment",
    sub: "Fix a mistake before the boxes leave.",
    blocks: [
      {
        steps: [
          "Open the shipment.",
          'Press "Change".',
          "You can change the receiver phone and name, the pickup branch (in the same city), what is inside each box, the value, and the note.",
          'Press "Save changes".',
        ],
      },
      { p: 'You can change a shipment only while it is "Saved" or "In batch" (still at the branch).' },
      {
        p: "A branch manager can also change the box type (category) and the weight. The new price shows at once. If the sender must pay more, take the money now. If the sender paid too much, the system asks for a refund. Wait for a yes or no.",
      },
      {
        warn: 'To change the city, the manager must cancel the shipment. Then open it, press "Copy to a new shipment", and pick the new city.',
      },
    ],
  },
  {
    id: "cancel",
    part: "role",
    perm: ["shipments.cancel"],
    title: "Cancel a shipment",
    sub: "Stop a shipment that should not travel.",
    blocks: [
      {
        steps: [
          "Open the shipment.",
          'Press "Cancel shipment" (red). On a phone, press "More" first.',
          "Write why you cancel.",
          'Press "Yes, cancel".',
        ],
      },
      { p: 'You can cancel only while it is "Saved" or "In batch".' },
      {
        warn: "If the sender already paid, do not give the money back yet. Wait for a yes or no on the refund (giving money back).",
      },
    ],
  },
  {
    id: "ask-refund",
    part: "role",
    perm: ["requests.ask"],
    feature: "requests",
    title: "Ask for a refund or return",
    sub: "Refund = give money back. Return = send the boxes back.",
    blocks: [
      {
        steps: [
          "Open the shipment.",
          'Press "Ask for refund or return".',
          'Pick "Give money back (refund)" or "Send the item back (return)".',
          "Write why.",
          'Press "Send question".',
        ],
      },
      { p: 'You see the answer on the "Refunds and returns" page. You also get an alert.' },
      {
        p: "If the answer to a refund is yes: give the money back from your branch, in the same money type. It shows as minus in your money check.",
      },
      { p: "If the answer to a return is yes:" },
      {
        list: [
          "The item is still at the sending branch: give it back to the sender there.",
          "The item is at the pickup branch: the system makes a trip back with a new code. Put it in a flight batch to the sending city. You do not need new stickers. The old stickers still work.",
          "The item is still on the way: scan it in when it arrives. Then the trip back starts by itself.",
          "The sender gets one message with the new code. The trip back is free.",
        ],
      },
    ],
  },
  {
    id: "pickup",
    part: "role",
    perm: ["pickup.do"],
    feature: "pickup",
    title: "Give the boxes to the receiver",
    sub: "When a receiver comes to pick up.",
    page: { href: "/pickup", label: "Open Pick up" },
    blocks: [
      {
        steps: [
          'Open "Pick up" in the menu.',
          "Type the code, scan the sticker, or type the receiver's phone. On a phone, press the camera button and scan the sticker or the receipt. You can also click an item in the list.",
          "Step 1: look at the ID card. The name and photo must match the person. Tick the box.",
          "Step 2: who picks up? The receiver, or someone else.",
          "Step 3 (only if money is still to pay): take the money. Take a photo of the proof if needed.",
          'Press "Done, give the item". Give all the boxes.',
        ],
      },
      {
        p: 'Someone else picks up? Only if the receiver agrees. Type the person\'s name from their ID. Pick how the receiver agreed: by SMS, or you called them. On a phone, the buttons under "Call the receiver" call the receiver.',
      },
      {
        p: "Is one box lost? Then the page says which one. Give the other boxes, and tell the receiver before you give them.",
      },
      {
        warn: "If you see a red message, do not give the boxes. For example: not all boxes are scanned in yet, or the item must be sent back.",
      },
      { p: "Nothing about the ID card is saved. When you finish, the sender gets a message." },
    ],
  },
  {
    id: "scan",
    part: "role",
    perm: ["scan.do"],
    feature: "scan",
    title: "Scan boxes at the branch",
    sub: "When boxes come in from the airport.",
    page: { href: "/scan", label: "Open Scan" },
    blocks: [
      {
        steps: [
          'Open "Scan" in the menu.',
          'Pick "In at branch".',
          'Scan the sticker on each box. On a phone, press the big button "Scan with the camera". On a computer, press "Camera" or use a USB scanner. You can also type the box code, like ADD-48213-1, and press "OK".',
          'When you scanned all the boxes, press "I scanned all I have. Show me the missing boxes".',
        ],
      },
      { p: 'When all boxes of a shipment are in, it becomes "Ready" and the receiver gets a message.' },
      {
        list: [
          "Green: good, saved.",
          "Yellow: you scanned this box before. Nothing changed.",
          "Red: a problem. Read the message.",
        ],
      },
      { warn: '"STOP: this item is cancelled" means: do not send it. Put it to the side and tell your manager.' },
      { p: '"Just check" only shows where a box is now. Nothing is saved.' },
      { tip: "The camera is blocked? Allow the camera for this website in your browser, then try again." },
    ],
  },
  {
    id: "incoming",
    part: "role",
    perm: ["batches.view"],
    feature: "incoming",
    title: "Items coming to my branch",
    sub: "See what is on the way to you.",
    page: { href: "/incoming", label: "Open Coming to my branch" },
    blocks: [
      {
        p: "This page shows items on the way to your branch. When new items come, you hear a sound and see a short message on every page.",
      },
      {
        list: [
          '"Boxes in" shows how many boxes are already scanned in, like 2/3.',
          'Press "Scan in" to go to the Scan page.',
          "You can turn the sound on or off here. This computer remembers it.",
        ],
      },
    ],
  },
  {
    id: "customers",
    part: "role",
    perm: ["customers.view"],
    feature: "customers",
    title: "Customers",
    sub: "Senders and receivers we know.",
    page: { href: "/customers", label: "Open Customers" },
    blocks: [
      {
        p: "Every sender and receiver is saved here. When you type a phone at the counter, the name fills in from this list.",
      },
      { p: '"Sent" and "Received" count the shipments of your own branch only.' },
      {
        p: 'Search by phone or name. Press "Shipments" to see their shipments. On a phone, the two small buttons call the customer or open WhatsApp.',
      },
      {
        p: 'Workers who save shipments: press "New shipment" next to a customer. The phone and name of the sender are filled in.',
      },
    ],
  },
  {
    id: "customers-edit",
    part: "role",
    perm: ["customers.edit"],
    feature: "customers",
    title: "Fix a customer name",
    sub: "When a name is spelled wrong.",
    blocks: [{ steps: ['Open "Customers" and find the customer.', "Change the name.", 'Press "Save".'] }],
  },
  {
    id: "resend",
    part: "role",
    perm: ["messages.resend"],
    feature: "messages",
    title: "Send a message again",
    sub: "When a customer did not get the SMS.",
    blocks: [
      { steps: ["Open the shipment.", 'Go down to "Messages".', 'Press "Resend" next to the message.'] },
      {
        p: '"Failed" means the message did not go out. Check the phone number. If it is wrong, change it, then resend.',
      },
    ],
  },

  // ------------------------------------------------------------------ BRANCH MANAGER
  {
    id: "batches",
    part: "role",
    perm: ["batches.manage"],
    feature: "batches",
    title: "Make a flight batch",
    sub: "Group shipments for one flight to one city.",
    page: { href: "/batches", label: "Open Flight batches" },
    blocks: [
      {
        steps: [
          'Open "Flight batches" in the menu. At the top you see the items that wait, for each city. Press "Make batch" next to the city. (Or press "New batch" and pick the city.)',
          "One batch goes to one city only. All waiting items are added by themselves. Do not want this? Take the tick away.",
          "Type the flight number, like ET 108. You can add it later, but it is needed before the airport.",
          "Type the air waybill number if you have it. The driver can also type it at the airport.",
          "Pick the driver to the airport. You can pick later.",
          'Press "Make batch".',
          'To add more later: in the batch, press "Add items" and tick the shipments. Only "Saved" shipments from your branch, going to that city, can be added.',
          'Press "Print item list" and give it to the driver.',
        ],
      },
      { tip: 'You can also add items from the Shipments page: tick the rows, then press "Add to a batch".' },
      {
        p: 'To take a shipment out of a batch, press "Take out" on its row. This works only while the batch is at the branch.',
      },
      { p: "The batch moves through 4 steps: At branch, At airport, Arrived, At pickup branch." },
      {
        list: [
          'At airport: when the driver scans all boxes at the airport, or when you press "Given to airline". No flight number yet? Type it in the same window.',
          "Arrived: when the driver collects the boxes at the other airport.",
          "At pickup branch: when all boxes are scanned in at the branches.",
        ],
      },
      {
        p: 'Press "change" next to "Airline cost" to type what the airline charged. It is used to see the profit of each route.',
      },
    ],
  },
  {
    id: "drivers",
    part: "role",
    perm: ["batches.manage"],
    feature: "drivers",
    title: "Give a batch to a driver",
    sub: "Who takes it to the airport, and who brings it back.",
    blocks: [
      {
        list: [
          "Driver to the airport: takes the batch from your branch to the airport and scans each box there.",
          "Driver from the airport: in the other city, collects the batch at the airport, scans each box, and brings it to the branches.",
        ],
      },
      { steps: ["Open the batch.", 'Press "change" next to the driver.', 'Pick the driver. Press "Save".'] },
      { p: 'The driver sees the batch on their "My trips" page.' },
      { p: 'No driver in the list? Ask your manager to add a worker with the role "Driver" in your city.' },
    ],
  },
  {
    id: "money-check",
    part: "role",
    perm: ["moneycheck.do"],
    feature: "money_check",
    title: "Daily money check",
    sub: "At the end of the day, check that the money is right.",
    page: { href: "/money-check", label: "Open Money check" },
    blocks: [
      {
        steps: [
          'Open "Money check" in the menu.',
          'For each worker and each payment type, you see "Should be" (what the system says).',
          "Count the cash. Type the counted amount. For mobile money and bank, check the payment photos and type the checked amount.",
          'Bank transfer: look at the bank account or the payment photos first. Is the amount right? Press "Same as should be". If not, type the real amount.',
          'The difference shows. "OK" in green means it matches.',
          "If there is a difference, write a note to explain it.",
          'Press "Save (not confirmed)" if you want to finish later.',
          'When every worker is checked, press "Confirm branch total", then "Yes, confirm".',
        ],
      },
      { warn: "A confirmed day is locked. Nobody can change it. If there is a difference, it will be reported." },
      { p: "Money given back (refunds) shows as minus on the day you gave it." },
      { p: '"Past checks" shows the days before. Days that nobody confirmed are at the top.' },
    ],
  },
  {
    id: "money-out",
    part: "role",
    perm: ["moneyout.view", "moneyout.add"],
    feature: "money_out",
    title: "Money out",
    sub: "Write down costs, and the cash you take to the bank.",
    page: { href: "/money-out", label: "Open Money out" },
    blocks: [
      {
        steps: [
          'Open "Money out" in the menu. Press "Add money out".',
          'Pick "A cost" (rent, fuel, tea) or "To the bank".',
          "Type what it was for and the amount.",
          'Take a photo of the paper if you have one. Press "Save".',
        ],
      },
      { p: "It is always saved for today." },
      {
        p: 'Typed it wrong? Press "Remove" and write why. Then add it again. A branch can do this only on the same day.',
      },
      {
        p: "Did you pay a cost from today's cash? The money check tells you. Add that money to the cash you counted, so it matches.",
      },
      { p: 'Reports, then "Branch money left", shows: money taken in, costs, money to the bank, and what is left.' },
      { warn: "Do not write refunds here. The system counts refunds by itself." },
    ],
  },
  {
    id: "supplies-branch",
    part: "role",
    perm: ["supplies.ask", "supplies.change"],
    feature: "supplies",
    title: "Branch supplies (bags, tape...)",
    sub: "See how many bags and other things you have. Use them. Ask for more when you need it.",
    page: { href: "/supplies", label: "Open Branch supplies" },
    blocks: [
      { p: "When supplies are sent to your branch, your count goes up at once. There are two kinds:" },
      {
        words: [
          [
            "Per shipment",
            'Like bags. When you save a shipment, pick the bags you used under "Bags and supplies used". The count goes down by itself.',
          ],
          ["By hand", 'Like tape, stickers, pens. When you open a new one, press "Use 1".'],
        ],
      },
      {
        list: [
          '"Count all": count everything (for example, once a week) and type all real numbers in one window. An empty box does not change.',
          '"Count again": count one supply and type the real number.',
          'Need more? Press "Ask for supplies". Branches do not ask each other.',
          '"History" shows every change: who, when and why.',
        ],
      },
      { tip: "When a supply is low (under the alert number), an alert is sent." },
      {
        words: [
          ["Low", "Fewer than the alert number. Ask for more."],
          ["Wrong count", "The system count is below 0. Please count again."],
        ],
      },
    ],
  },
  {
    id: "damage-report",
    part: "role",
    perm: ["damage.report", "trips.drive"],
    feature: "damage",
    title: "Report a damaged item",
    sub: "You see a broken, wet or open box? Report it with photos.",
    blocks: [
      {
        p: "You can report damage at any step before pick up: at the counter, at the airport, or when the receiver sees it at pick up.",
      },
      {
        steps: [
          "Open the shipment (or the item on the Pick up page).",
          'Press "Report damage". On a phone, press "More" first.',
          "Tick the damaged box or boxes.",
          'Write what is damaged, like "box is wet" or "glass is broken".',
          'Take 1 to 4 photos. Press "Send report".',
        ],
      },
      {
        p: 'Drivers: on "My trips", press "Report damage" and pick the item. Or on the Scan page, press "Report damage" under the box you scanned. You can report only boxes in your own batches.',
      },
      { p: "The report is checked. The answer is one of these: pay the customer, fix it, or no action." },
      { tip: "Take clear photos, so the damage is easy to see." },
    ],
  },
  {
    id: "lost-box",
    part: "role",
    perm: ["shipments.cancel"],
    title: "A box is lost",
    sub: "When a box never comes from the airline.",
    blocks: [
      { p: "Ask the airline first. Do this only when they say that the box is lost." },
      {
        steps: [
          "Open the shipment at the pickup branch.",
          'Press "Lost" next to the box.',
          "Write what the airline said.",
          'Press "Yes, it is lost".',
          "Call the receiver and tell them.",
        ],
      },
      {
        list: [
          "The other boxes can be picked up when they are all scanned in.",
          "The money for the lost box waits for an answer on the Damage page.",
          "If all boxes are lost, the item is closed as cancelled. If it was paid, a refund (money back) waits for a yes or no.",
        ],
      },
      { p: 'Pressed by mistake? Press "Not lost" next to the box. This works until the other boxes are ready.' },
      { p: "The box comes later? Scan it in like every box. The page tells you what to do." },
    ],
  },
  {
    id: "damage-decide",
    part: "role",
    perm: ["damage.decide"],
    feature: "damage",
    title: "Decide about damaged items",
    sub: "Look at the photos. Choose what to do.",
    page: { href: "/damage", label: "Open Damage" },
    blocks: [
      {
        steps: [
          'Open "Damage". The tab "Waiting for an answer" shows new reports.',
          'Look at the photos and the text. Press "Decide".',
          'Choose: "Pay the customer", "Fix it" or "No action".',
          'For "Pay the customer", type the amount. Write a note to the branch if you want. Press "Save answer".',
        ],
      },
      { warn: '"Pay the customer" only writes the amount down. It does not change the daily money check.' },
      { tip: 'Reports, tab "Damage", shows how many damage reports each branch has.' },
    ],
  },
  {
    id: "supplies-owner",
    part: "role",
    perm: ["supplies.send", "supplies.items"],
    feature: "supplies",
    title: "Send supplies to branches",
    sub: "Make the supply list, send supplies, answer asks.",
    page: { href: "/supplies", label: "Open Branch supplies" },
    blocks: [
      {
        steps: [
          'Open "Branch supplies", then the "Supply list" tab. Add each thing: name, how it goes down (per shipment or by hand), unit and the alert number.',
          'Press "Send supplies to a branch". Pick the branch, the supplies and how many. Press Send. The branch count goes up at once.',
          'Asks from branches are in the "Asks" tab. Press "Send these" or "Say no".',
        ],
      },
      {
        p: '"How many we have" with "All branches" shows every branch in one table. Orange is low, red is a wrong count.',
      },
      {
        tip: 'Who gets low alerts: anyone whose role has "Get an alert when supplies are low". Change it on the Roles page.',
      },
      { p: 'To turn this whole part off, the super admin uses Feature Switches ("Branch supplies").' },
    ],
  },
  {
    id: "money-check-view",
    part: "role",
    perm: ["moneycheck.view"],
    feature: "money_check",
    title: "See money checks",
    sub: "See the daily money of each branch.",
    page: { href: "/money-check", label: "Open Money check" },
    blocks: [
      {
        p: 'Open "Money check". Pick a branch and a day. You see what each worker took, what was counted, and the difference.',
      },
      {
        p: '"Past checks" shows all days. Days that nobody confirmed are at the top. You also get an alert about them the next day. A red difference needs your attention. Read the note of the manager.',
      },
    ],
  },
  {
    id: "unlock",
    part: "role",
    perm: ["users.unlock", "users.view"],
    title: "Workers: see and unlock",
    sub: "Help a worker who cannot log in.",
    page: { href: "/workers", label: "Open Workers" },
    blocks: [
      { p: "The Workers page shows the people of your branch, their role, and their last login." },
      {
        p: "A worker typed the wrong password too many times (normally 5)? Their account is locked for a while (normally 1 hour). To open it now:",
      },
      { steps: ['Open "Workers".', 'Find the worker. Their status says "Locked".', 'Press "Unlock".'] },
      { p: "You cannot change an account that is stronger than yours." },
    ],
  },
  {
    id: "activity",
    part: "role",
    perm: ["activity.view"],
    feature: "activity",
    title: "Activity Log",
    sub: "See who did what, and when.",
    page: { href: "/activity", label: "Open Activity Log" },
    blocks: [
      {
        p: "Every important action is saved here: saving, changing, cancelling, scanning, payments, money checks, logins and more.",
      },
      {
        p: "Search by text or name. Use the filter for dates, branch or kind of action. Click a row to see the old and new values.",
      },
    ],
  },
  {
    id: "reports",
    part: "role",
    perm: ["reports.view"],
    feature: "reports",
    title: "Reports",
    sub: "Numbers about items, money and speed.",
    page: { href: "/reports", label: "Open Reports" },
    blocks: [
      {
        steps: [
          'Open "Reports".',
          "Pick the dates: last 7 days, last 30 days, last 3 months, last year, or your own dates.",
          "Pick a branch, or all branches.",
        ],
      },
      {
        p: 'You see: items by day and by hour, the busiest routes, the slowest branches, and the average time from saving to "ready to pick up".',
      },
      {
        p: '"Profit per route" can show a yellow warning: some flight batches have no airline cost. Then the profit is too high. Open these batches and type the airline cost.',
      },
    ],
  },
  {
    id: "reports-export",
    part: "role",
    perm: ["reports.export"],
    feature: "reports",
    title: "Download a report",
    sub: "Get a report as Excel or PDF.",
    blocks: [
      {
        p: 'On the Reports page, press "Excel" or "PDF". The file downloads to your computer. Excel is good for more math. PDF is good for printing.',
      },
    ],
  },

  // ------------------------------------------------------------------ DRIVER
  {
    id: "trips",
    part: "role",
    perm: ["trips.drive"],
    feature: "drivers",
    title: "My trips",
    sub: "Your batches to and from the airport.",
    page: { href: "/trips", label: "Open My trips" },
    blocks: [
      {
        p: 'When a branch manager gives you a batch, it shows on "My trips". You see where to pick up the boxes, the branch phone, and where to bring them. On a phone, tap a trip to open it.',
      },
      { p: "Take to the airport:" },
      {
        steps: [
          "Pick up the boxes at the branch. Check them with the item list.",
          'At the airport, press "Scan boxes at the airport". The camera opens by itself.',
          "Scan the sticker of every box when you give it to the airline.",
          'Type the air waybill number from the airline paper. Take a photo of the paper. Press "Save".',
        ],
      },
      { p: "Bring from the airport:" },
      {
        steps: [
          "At the airport, show the air waybill at the cargo office.",
          'Press "Scan boxes I collect". The camera opens by itself.',
          "Scan the sticker of every box when you take it from the airline.",
          'Bring the boxes to the branches shown under "Bring the boxes to".',
        ],
      },
      { p: "You can only scan at the airport. The branch scans the boxes when they come in." },
      { warn: "Count the boxes. If a box is missing, call the branch at once." },
    ],
  },
  {
    id: "driver-scan",
    part: "role",
    perm: ["trips.drive"],
    feature: "scan",
    title: "Scanning at the airport",
    sub: "Use the phone camera to read stickers.",
    blocks: [
      {
        list: [
          'Press "Scan with the camera" (on a computer: "Camera") and hold the sticker inside the white square. On a phone the camera fills the screen. Press "Close" to go back.',
          "After each scan you hear a sound and the phone shakes a little. An iPhone does not shake.",
          'Green: saved. You also see how many boxes of the batch are done, like "12 of 24".',
          "Yellow: you scanned this box before. Nothing changed.",
          "Red: a problem. Read the message.",
        ],
      },
      {
        warn: '"STOP: this item is cancelled" means: do not give it to the airline. Put it to the side and call the branch.',
      },
      {
        tip: 'The camera does not open? Allow the camera for this website. Or type the box code, like ADD-48213-1, and press "OK".',
      },
    ],
  },

  // ------------------------------------------------------------------ OWNER
  {
    id: "requests",
    part: "role",
    perm: ["requests.decide"],
    feature: "requests",
    title: "Answer refunds and returns",
    sub: "The branch asks. You say yes or no.",
    page: { href: "/requests", label: "Open Refunds and returns" },
    blocks: [
      {
        p: "Branches ask for a refund (give money back) or a return (send the boxes back). Items not picked up for too long also come here.",
      },
      {
        steps: [
          'Open "Refunds and returns". The tab "Waiting for an answer" shows open cases. Quicker: press the alert on the bell. The question opens at once.',
          'Press "Answer" on a case.',
          'Read the reason. Say yes or no. For items not picked up: "Keep it at the branch" or "Return it".',
          "Write a note to the branch if you want. Save.",
        ],
      },
      {
        p: "The branch is told at once. A refund is given back by the branch that took the money, in the same money type. It shows as minus in that branch's money check.",
      },
      {
        p: "If you say yes to a return, the item goes back to the sender with a new code. The trip back is free. You can follow it like any other item.",
      },
    ],
  },
  {
    id: "watchdog",
    part: "role",
    perm: ["watchdog.view"],
    feature: "watchdog",
    title: "Watchdog",
    sub: "The system watches for problems for you.",
    page: { href: "/watchdog", label: "Open Watchdog" },
    blocks: [
      {
        p: "Watchdog looks for strange activity, money differences, late items, and system health. System health means: is the system fast and working well?",
      },
      {
        list: [
          '"All good" means nothing strange was found.',
          '"Background work" shows jobs the system runs by itself, like finding late items and sending messages again.',
          '"WhatsApp / SMS" shows if messages can be sent.',
        ],
      },
    ],
  },
  {
    id: "messages-page",
    part: "role",
    perm: ["messages.view"],
    feature: "messages",
    title: "Messages and their cost",
    sub: "All SMS and WhatsApp messages.",
    page: { href: "/messages", label: "Open Messages" },
    blocks: [
      { p: "See every message sent to customers, its status, and the cost this month (in US dollars)." },
      {
        list: [
          '"Failed": the message did not go out. Failed messages are tried again 3 times by themselves.',
          '"Not sent (off)": messages are turned off.',
          '"Send a test": send a test message to a phone to check that sending works.',
        ],
      },
    ],
  },
  {
    id: "workers-manage",
    part: "role",
    perm: ["users.manage"],
    title: "Add and change workers",
    sub: "Give a new worker an account.",
    page: { href: "/workers", label: "Open Workers" },
    blocks: [
      {
        steps: [
          'Open "Workers". Press "Add worker".',
          "Type the full name and phone number. The worker logs in with this phone.",
          "Pick the role and the branch. Each worker belongs to one branch.",
          "Type a first password (at least 6 letters or numbers). Tell it to the worker.",
          'Press "Save".',
        ],
      },
      { p: "Click a worker to change them. You can:" },
      {
        list: [
          '"Set new password": when they forgot it. They must log in again.',
          '"Turn off (left company)": they cannot log in any more. All their history stays saved. You can turn it on again later.',
          '"Log out of all devices": for example when a phone is lost.',
          '"Reset authenticator app": only for two-step login, when the phone is lost or changed.',
        ],
      },
      { warn: "Never share one account between two workers. Each worker needs their own account." },
    ],
  },
  {
    id: "online-now",
    part: "role",
    perm: ["users.online"],
    title: "See who is online now",
    sub: "Which workers are logged in at this moment.",
    page: { href: "/workers/online", label: "Open Online now" },
    blocks: [
      {
        steps: [
          'Open "Online now" in the menu (under Setup), or press "Online now" on the Workers page.',
          "You see one line for each phone or computer where a worker is logged in.",
        ],
      },
      {
        list: [
          'Green "Online now": they used the system in the last 5 minutes.',
          'Gray "Logged in": they are still logged in, but did nothing for a while. "Last seen" shows when.',
          "The list updates by itself every 30 seconds.",
          "On the Workers page, a green dot next to a name means the worker is online now.",
        ],
      },
      {
        p: 'Press "Log out" on a line to close that one device (for example a phone that was left open). The worker can log in again with their password. To stop a worker for good, turn off their account.',
      },
      { warn: "You cannot log out a worker whose role can do more than your own role." },
    ],
  },
  {
    id: "places",
    part: "role",
    perm: ["branches.manage", "countries.manage"],
    title: "Branches and cities",
    sub: "Add or change places.",
    page: { href: "/places", label: "Open Branches" },
    blocks: [
      { p: "The order is: country, then city, then branch." },
      {
        steps: [
          'Open "Branches" in the menu.',
          'To add a branch: press "Add branch". Pick the city. Type the name, address and phone. The address and phone are shown to customers on the tracking page.',
          'Press "Save".',
        ],
      },
      {
        p: "Turn off a branch (for example during building repair): it cannot save new items, and nobody can pick it as a pickup branch. Items already on the way still arrive.",
      },
      { p: "A city or country that is turned off takes no new items. It is hidden in the New shipment form." },
      {
        p: "Only the super admin can add countries. The city code (3 letters, like ADD) is used at the start of each code. It cannot be changed later.",
      },
    ],
  },
  {
    id: "prices",
    part: "role",
    perm: ["prices.manage"],
    title: "Prices",
    sub: "Set the price for each route and box type.",
    page: { href: "/prices", label: "Open Prices" },
    blocks: [
      { p: "A route is from one city to another city. Each route can have its own prices." },
      { p: 'First, make the categories (box types). Press "Categories". There are 3 kinds:' },
      {
        words: [
          ["Per box", "One price for each box."],
          ["Per kg", "Price × weight. For big or heavy items."],
          ["Fixed price", "One price for special items, like a passport or a laptop."],
        ],
      },
      {
        steps: [
          'Pick the "From city" and the "To city". They must be different.',
          "Type the price for each category, in each money type.",
          'Press "Save prices".',
        ],
      },
      { tip: '"Copy from route" takes all prices from another route. Then change only what is different.' },
      {
        p: 'To raise or lower many prices at once, press "Change all prices". Type how many percent (%). You see the new prices first. Nothing changes until you press the button.',
      },
      { p: "New prices are used for new shipments only. Old shipments keep their price." },
    ],
  },
  {
    id: "roles",
    part: "role",
    perm: ["roles.manage"],
    title: "Roles",
    sub: "Choose what each kind of worker may do.",
    page: { href: "/roles", label: "Open Roles" },
    blocks: [
      {
        p: "A role is a list of things a worker may do. There are ready-made roles: Owner, Branch manager, Counter worker, Driver.",
      },
      {
        steps: [
          'Open "Roles". Press "Make a role".',
          "Type the role name and what it is for.",
          "Tick what this role may do.",
          'Tick "Sees all branches" only if this role works for all branches. If not ticked, the worker sees only their own branch.',
          'Press "Save".',
        ],
      },
      { warn: "Give each role only what it needs. For example, a counter worker does not need to change prices." },
    ],
  },
  {
    id: "settings",
    part: "role",
    perm: ["settings.manage"],
    title: "Settings",
    sub: "Company look, rules, message texts and payment types.",
    page: { href: "/settings", label: "Open Settings" },
    blocks: [
      {
        words: [
          ["Branding", "Company name, slogan, logo, brand color, and the picture on the login page."],
          [
            "Rules",
            'Max weight per box, forbidden items, days before "not picked up", late item alert, auto logout time, the calendar for dates (normal or Ethiopian), the pick up reminder, and the daily message.',
          ],
          ["Message texts", "The words of the SMS and WhatsApp messages."],
          ["Telegram", "The Telegram bot that sends alerts and backups to a phone. Only the super admin sees it."],
          [
            "Payment types",
            'Ways customers can pay, like Cash or Mobile money. Tick "Needs photo" if workers must take a photo of the proof.',
          ],
        ],
      },
      {
        list: [
          "Forbidden items: one per line, at most 100 items. Workers see a warning. They are not blocked.",
          "Message texts: at most 500 letters each. Keep them short: one SMS is 160 letters.",
          "In message texts you can use these words: {code}, {branch}, {phone}, {company}, {link}. The system fills them in for each customer.",
          "Two payment types cannot have the same name.",
          "Pick up reminder: one message to the receiver when an item waits too long. 0 = off. Each message costs money.",
          "Daily message: the numbers of the day on your phone, with Telegram. It is free. Telegram is a chat app.",
          "More on Telegram: a message when the daily backup worked, the locked backup file, and alerts about money given back, big discounts and locked accounts.",
        ],
      },
    ],
  },
  {
    id: "features",
    part: "role",
    perm: ["features.manage"],
    title: "Feature Switches",
    sub: "Turn parts of the system on or off.",
    page: { href: "/features", label: "Open Feature Switches" },
    blocks: [
      { p: "Turn a part of the system ON or OFF for the whole company. The change works at once." },
      { p: "When a part is OFF, its page and buttons are hidden, and its help is hidden here too." },
      { p: '"Change history" shows who changed what, and when.' },
    ],
  },
];

export type HelpViewer = {
  can: (perm: string) => boolean;
  on: (feature: string) => boolean;
  isOwner: boolean;
  company?: string;
};

/** In the help texts, {{company}} is the company name from Settings > Branding. */
export const COMPANY_WORD = "{{company}}";

/** Puts the company name in place of {{company}} in every text of a topic. */
export function fillCompany(t: HelpTopic, company: string): HelpTopic {
  const f = (x: string) => x.replaceAll(COMPANY_WORD, company);
  const blocks = t.blocks.map((b): HelpBlock => {
    if ("p" in b) return { p: f(b.p) };
    if ("steps" in b) return { steps: b.steps.map(f) };
    if ("list" in b) return { list: b.list.map(f) };
    if ("words" in b) return { words: b.words.map(([w, m]) => [f(w), f(m)] as [string, string]) };
    if ("tip" in b) return { tip: f(b.tip) };
    return { warn: f(b.warn) };
  });
  return { ...t, title: f(t.title), sub: f(t.sub), blocks };
}

/** The topics this worker may see: all general topics, plus the topics for their role. */
export function topicsFor(v: HelpViewer, topics: HelpTopic[] = HELP_TOPICS): HelpTopic[] {
  return filterTopics(v, topics).map((t) => fillCompany(t, companyName(v.company)));
}

function filterTopics(v: HelpViewer, topics: HelpTopic[]): HelpTopic[] {
  return topics.filter((t) => {
    if (t.feature && !v.on(t.feature)) return false;
    if (t.ownerOnly && !v.isOwner) return false;
    if (t.perm && !t.perm.some(v.can)) return false;
    return true;
  });
}

/** All the words of a topic, for the search box. */
export function topicText(t: HelpTopic): string {
  const parts: string[] = [t.title, t.sub];
  for (const b of t.blocks) {
    if ("p" in b) parts.push(b.p);
    else if ("steps" in b) parts.push(...b.steps);
    else if ("list" in b) parts.push(...b.list);
    else if ("words" in b) parts.push(...b.words.flat());
    else if ("tip" in b) parts.push(b.tip);
    else parts.push(b.warn);
  }
  return parts.join(" ").toLowerCase();
}
