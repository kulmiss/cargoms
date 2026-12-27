// The Help guide. For drivers. See content.ts for how it works.
import type { HelpTopic } from "./types";

export const DRIVER_TOPICS: HelpTopic[] = [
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
          "Is the flight number missing, or are the boxes on another flight? Write the right number in the same place.",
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
];
