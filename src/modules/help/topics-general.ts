// The Help guide. For everyone. See content.ts for how it works.
import type { HelpTopic } from "./types";

export const GENERAL_TOPICS: HelpTopic[] = [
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
          '"3d 4h late": the item is slower than normal on its route. The time is 3 days and 4 hours more than the normal time.',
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
];
