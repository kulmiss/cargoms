// The Help guide. For the people at the counter. See content.ts for how it works.
import type { HelpTopic } from "./types";

export const COUNTER_TOPICS: HelpTopic[] = [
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
          'Boxes: for each box, pick the size (category), and press all that is inside, like "Clothes" and "Shoes". Type more details only if needed: workers see them, but they are not on the receipt. Type the weight if the price is per kg. Type the value (what it is worth).',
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
      {
        p: "Does the company take VAT (a tax on top of the price)? Then the system adds it by itself. The total on the screen is what the customer pays.",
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
          'Press "Done — give the item". Give all the boxes.',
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
];
