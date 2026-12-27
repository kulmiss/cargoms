// The list of all features (modules). Each one can be turned ON or OFF
// on the Feature Switches page. "core" features are always ON.
// "needs" = other features this one cannot work without.

export type FeatureDef = {
  key: string;
  name: string;
  description: string;
  core?: boolean;
  needs?: string[];
  defaultOn?: boolean; // default true
};

export const FEATURES: FeatureDef[] = [
  { key: "login", name: "Login", description: "Log in with phone and password.", core: true },
  { key: "shipments", name: "Shipments", description: "Save, change and see shipments.", core: true },
  { key: "places", name: "Countries and branches", description: "Countries, cities and branches.", core: true },
  { key: "workers", name: "Workers and roles", description: "Workers, roles and permissions.", core: true },
  { key: "settings", name: "Settings", description: "Settings and branding.", core: true },
  { key: "activity", name: "Activity Log", description: "Saves who did what and when.", core: true },

  { key: "customers", name: "Saved customers", description: "Typing a phone fills in the name.", needs: ["shipments"] },
  {
    key: "contact_buttons",
    name: "Call and WhatsApp buttons",
    description: "On phones: call or write to a customer with one tap. WhatsApp opens on the worker's own phone.",
    needs: ["shipments"],
  },
  {
    key: "discounts",
    name: "Discounts",
    description: "Branch managers can give a discount with a reason.",
    needs: ["shipments"],
  },
  { key: "item_photos", name: "Item photos", description: "Take a photo of items when saving.", needs: ["shipments"] },
  {
    key: "printing",
    name: "Receipts and stickers",
    description: "Print receipts and QR stickers.",
    needs: ["shipments"],
  },
  { key: "shortcuts", name: "Keyboard shortcuts", description: "Fast keys for counter work.", needs: ["shipments"] },
  {
    key: "supplies",
    name: "Branch supplies",
    description: "Count bags, tape and other things at each branch. Shipments use them. Alert when low.",
    needs: ["shipments"],
  },
  {
    key: "money_check",
    name: "Daily money check",
    description: "End of day: check each worker's money, then the branch total.",
    needs: ["shipments"],
  },
  {
    key: "money_out",
    name: "Money out",
    description: "Branches write down their costs and the cash they take to the bank.",
    needs: ["shipments"],
  },

  {
    key: "scan",
    name: "QR scanning",
    description: "Scan stickers with a phone camera or USB scanner.",
    needs: ["shipments"],
  },
  {
    key: "batches",
    name: "Flight batches",
    description: "Group items for one flight. Print the item list.",
    needs: ["shipments", "scan"],
  },
  {
    key: "drivers",
    name: "Drivers",
    description: "Drivers take batches to and from the airport and scan them there.",
    needs: ["batches"],
  },
  {
    key: "driver_app",
    name: "Driver app",
    description: "Drivers use the phone app for their trips. OFF: the app stops, and drivers use the website.",
    needs: ["drivers"],
  },
  {
    key: "incoming",
    name: "Coming to my branch",
    description: "List of items on the way, with sound and pop-up.",
    needs: ["batches"],
  },

  {
    key: "pickup",
    name: "Pick up",
    description: "Give items to the receiver after the ID check.",
    needs: ["shipments"],
  },
  {
    key: "requests",
    name: "Refunds and returns",
    description: "Branches ask, the owner says yes or no.",
    needs: ["shipments"],
  },
  {
    key: "damage",
    name: "Damage reports",
    description: "Workers report damaged boxes with photos. The owner decides what to do.",
    needs: ["shipments"],
  },
  {
    key: "not_picked_up",
    name: "Not picked up items",
    description: "Finds items left too long at the branch.",
    needs: ["pickup"],
  },

  {
    key: "messages",
    name: "WhatsApp and SMS",
    description: "Send messages to customers (Twilio).",
    needs: ["shipments"],
  },
  {
    key: "reset_sms",
    name: "Password reset by SMS",
    description: "Workers get a code by SMS to set a new password.",
    needs: ["messages"],
  },

  {
    key: "tracking",
    name: "Public tracking page",
    description: "Customers check their item with the code.",
    needs: ["shipments"],
  },
  {
    key: "public_branches",
    name: "Public branch list",
    description: "A public page with all branches.",
    needs: ["places"],
  },
  {
    key: "dashboard",
    name: "Home charts and map",
    description: "Charts and a map on the home page.",
    needs: ["shipments"],
  },
  {
    key: "reports",
    name: "Reports",
    description: "Money, items and not picked up reports. Excel and PDF.",
    needs: ["shipments"],
  },
  {
    key: "smart_reports",
    name: "Smart reports",
    description: "Busiest routes, slowest branches, best days.",
    needs: ["reports"],
  },
  {
    key: "late_alerts",
    name: "Late item alerts",
    description: "Alert when an item is slower than normal.",
    needs: ["batches"],
  },
  { key: "watchdog", name: "Watchdog", description: "Strange activity and system health.", needs: ["activity"] },
  {
    key: "archive",
    name: "Archive old shipments",
    description: "Shipments older than 2 years move to the archive (still searchable).",
    needs: ["shipments"],
  },
];

export const FEATURE_MAP = Object.fromEntries(FEATURES.map((f) => [f.key, f]));

/** All features that `key` needs, directly or not. */
export function neededBy(key: string, seen = new Set<string>()): string[] {
  for (const n of FEATURE_MAP[key]?.needs ?? []) {
    if (!seen.has(n)) {
      seen.add(n);
      neededBy(n, seen);
    }
  }
  return [...seen];
}

/** All features that need `key`, directly or not. */
export function dependentsOf(key: string): string[] {
  return FEATURES.filter((f) => neededBy(f.key).includes(key)).map((f) => f.key);
}
