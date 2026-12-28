// The Help guide. For the people who run the company. See content.ts for how it works.
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";
import type { HelpTopic } from "./types";

export const OWNER_TOPICS: HelpTopic[] = [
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
        p: 'Only the super admin can add or change countries. Press "Add country" and type the name to find it. Check the phone numbers, money types and time zone before you save. A money type that items use cannot be taken away. The city code (3 letters, like ADD) is used at the start of each code. It cannot be changed later.',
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
          [
            "Item tags",
            "What can be inside a box, like Clothes or Shoes. The counter worker picks one or more for each box, and they show on the receipt. They do not change the price. Only the super admin sees it.",
          ],
          ["Telegram", "The Telegram bot that sends alerts and backups to a phone. Only the super admin sees it."],
          ["Email", "The email account that sends reports and alerts. Only the super admin sees it."],
          [
            "Driver phone alerts",
            "The phone of a driver rings for a new, changed or cancelled trip, also when the driver app is closed. Only the super admin sees it.",
          ],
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
          "Email of the accountant (in Rules): gets the money and VAT report on the first day of each month. No login is needed.",
          "Daily message: the numbers of the day on your phone, with Telegram. It is free. Telegram is a chat app.",
          "More on Telegram: a message when the daily backup worked, the locked backup file, and alerts about money given back, big discounts and locked accounts.",
        ],
      },
    ],
  },
  {
    id: "tax",
    part: "role",
    perm: ["tax.manage"],
    title: "TIN and VAT",
    sub: "Tax numbers on the receipt, and VAT on top of the price.",
    page: { href: "/settings?tab=tax", label: "Open TIN and VAT" },
    blocks: [
      {
        words: [
          ["TIN", "The tax number of the company."],
          ["VAT", "A tax that the customer pays on top of the price. The company gives it to the tax office."],
        ],
      },
      {
        steps: [
          'Open "Settings", then "TIN and VAT". Each country has its own box.',
          "Type the TIN number and the VAT number.",
          'To take VAT: type the VAT percent and turn on "Add VAT to the price".',
          'Read the example, then press "Save".',
        ],
      },
      {
        list: [
          "An item uses the numbers of the country it is sent from.",
          "VAT comes after all discounts. Example: 1,000 minus 100 discount, plus 15% VAT, is 1,035.",
          "A change is only for new items. Old items and old receipts stay the same.",
          'Reports, then "VAT for each month", shows the VAT for your accountant.',
        ],
      },
      { warn: "Ask your accountant first: which percent is right, and if you need another official receipt too." },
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
  {
    id: "landing-page",
    part: "role",
    perm: [ONLY_SUPER_ADMIN],
    title: "Change the landing page",
    sub: "The page that customers see first.",
    page: { href: "/website", label: "Open Landing page" },
    blocks: [
      { p: "You can change the 2 colors, the texts, the pictures and the parts of the page." },
      {
        steps: [
          'Open "Landing page" in the menu.',
          "Press a part in the preview, or in the list. Its boxes open.",
          "Change what you want. It is saved by itself. Customers do not see it yet.",
          "Look at the preview, for a computer and for a phone.",
          'Press "Publish". Now customers see it.',
        ],
      },
      {
        list: [
          'Hide a part: turn off "Customers see this part". "Move up" and "Move down" change its place.',
          '"Add your own part" makes a new part with a title, a text and a picture.',
          "An empty box brings the first text back.",
          "Words like {company} are filled in by the system. Do not change them.",
        ],
      },
      {
        p: 'Did you make a mistake? Open "Go back" at the end of the list. You can go back to the last version, or start again with the first design.',
      },
      { p: "The cities, branches and tracking always come from the system." },
    ],
  },
  {
    id: "email-setup",
    part: "role",
    perm: [ONLY_SUPER_ADMIN],
    title: "Set up the emails",
    sub: "The account that sends reports and alerts to the team.",
    page: { href: "/settings?tab=email", label: "Open Settings > Email" },
    blocks: [
      {
        steps: [
          "Pick who sends your emails. Gmail is a good start.",
          "Type the email address and its password. For Gmail this is an App password (16 letters), not your normal password. You make it in your Google account, under 2-Step Verification.",
          'Press "Save email account".',
          'Type your own address under "Test it" and press "Send a test".',
          'Type the email address of each owner and manager in "Workers".',
        ],
      },
      {
        list: [
          "You get an email when the backup or the system has a problem, and when a new version is ready. The owner does not get these.",
          'The list shows sent and failed emails. Press "Send again" on a failed one.',
          "The password is locked, and never shown again.",
          "You have your own domain name later? Change the account here. Nothing else is needed.",
        ],
      },
      { warn: "Check each address well. The emails hold money numbers." },
    ],
  },
  {
    id: "update-and-backup",
    part: "role",
    perm: [ONLY_SUPER_ADMIN],
    title: "Update and backup",
    sub: "Get the new version, and keep a copy of everything.",
    page: { href: "/system", label: "Open Update and backup" },
    blocks: [
      {
        steps: [
          'Press "Look for a new version". You see what is new.',
          'Press "Update now" and type your login password.',
          "The system makes a backup and builds the new version. Everybody can keep working.",
          'Then it closes for 1 to 3 minutes. Workers see "Updating, please wait". A half-filled form stays on the screen.',
          "The new version is tested, and the system opens again.",
        ],
      },
      {
        p: "If something goes wrong, the old version and the old data come back by themselves. Nothing is lost.",
      },
      {
        p: '"Make a backup file" makes one zip file with everything: the database, photos, code, secret keys and Excel lists.',
      },
      {
        list: [
          "Choose a password for the file, and write it on paper. If it is lost, nobody can open the file.",
          "Keep the file in a safe place. It holds all customers and all keys. Do not send it to anybody.",
          "To open it on Windows, use the free program 7-Zip.",
          "The file is deleted from the server after 24 hours, so download it soon.",
        ],
      },
    ],
  },
];
