// The Help guide. For branch managers. See content.ts for how it works.
import type { HelpTopic } from "./types";

export const MANAGER_TOPICS: HelpTopic[] = [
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
          'At airport: when the driver scans all boxes at the airport, or when you press "Given to airline". No flight number yet? Type it in the same window. Press this button only when the airline has the boxes: you can\'t undo it.',
          "The driver can write or correct the flight number at the airport. You get an alert if it was another number.",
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
      { p: 'The driver sees the batch on their "My trips" page, and gets an alert.' },
      {
        p: 'A driver with the driver app also scans the boxes when taking them from the branch and when giving them to the branch. You still scan every box in with "In at branch".',
      },
      {
        p: "The driver can tell you that a box is lost or that the trip is late. You get an alert, and you see it on the page of the batch. Only you can mark a box as lost.",
      },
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
      { p: "Does the box come later? Scan it in with its sticker, also when the item is closed or went back." },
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
      {
        p: 'When an item was returned or cancelled, "Profit per route" counts only the money you kept for it.',
      },
      {
        p: '"VAT for each month" shows the VAT (tax) of new items. It always counts whole months, also when you pick only some days of a month.',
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
];
