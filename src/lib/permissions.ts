// All permissions in the system. Each one is a thing a person may do.
// Roles are lists of these keys.

export type PermGroup = { group: string; perms: { key: string; label: string }[] };

export const PERMISSION_GROUPS: PermGroup[] = [
  {
    group: "Shipments",
    perms: [
      { key: "shipments.view", label: "See shipments" },
      { key: "shipments.create", label: "Save new shipments" },
      { key: "shipments.edit", label: "Change shipments (before they leave)" },
      { key: "shipments.cancel", label: "Cancel shipments" },
      { key: "shipments.discount", label: "Give discounts" },
      { key: "payments.take", label: "Take payments" },
      { key: "customers.view", label: "See customers" },
      { key: "customers.edit", label: "Change customers" },
    ],
  },
  {
    group: "Daily money check",
    perms: [
      { key: "moneycheck.do", label: "Do the daily money check" },
      { key: "moneycheck.view", label: "See money checks" },
    ],
  },
  {
    group: "Flights and scanning",
    perms: [
      { key: "batches.view", label: "See flight batches" },
      { key: "batches.manage", label: "Make and move flight batches" },
      { key: "scan.do", label: "Scan items" },
      { key: "trips.drive", label: "Driver: take batches to and from the airport" },
    ],
  },
  {
    group: "Pick up",
    perms: [
      { key: "pickup.do", label: "Hand items to receivers" },
      { key: "requests.ask", label: "Ask owner for refund or return" },
      { key: "requests.decide", label: "Say yes or no to refunds and returns" },
    ],
  },
  {
    group: "Messages",
    perms: [
      { key: "messages.resend", label: "Send messages again" },
      { key: "messages.view", label: "See message list and cost" },
    ],
  },
  {
    group: "Reports and alerts",
    perms: [
      { key: "reports.view", label: "See reports" },
      { key: "reports.export", label: "Download reports (Excel, PDF)" },
      { key: "watchdog.view", label: "See the Watchdog page" },
      { key: "activity.view", label: "See the Activity Log" },
    ],
  },
  {
    group: "Company setup",
    perms: [
      { key: "branches.manage", label: "Add and change branches" },
      { key: "countries.manage", label: "Add countries and cities" },
      { key: "prices.manage", label: "Change prices" },
      { key: "users.view", label: "See workers" },
      { key: "users.manage", label: "Add and change workers" },
      { key: "users.unlock", label: "Unlock locked accounts" },
      { key: "users.logoutAll", label: "Log a worker out of all devices" },
      { key: "roles.manage", label: "Make roles and change permissions" },
      { key: "settings.manage", label: "Change settings and branding" },
      { key: "features.manage", label: "Turn features on and off" },
    ],
  },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.perms.map((p) => p.key));

const COUNTER = [
  "shipments.view", "shipments.create", "shipments.edit", "payments.take",
  "customers.view", "batches.view", "scan.do", "pickup.do", "messages.resend",
];

const MANAGER = [
  ...COUNTER,
  "shipments.cancel", "shipments.discount", "batches.manage", "moneycheck.do",
  "moneycheck.view", "requests.ask", "users.view", "users.unlock", "activity.view",
  "reports.view", "customers.edit",
];

const OWNER = ALL_PERMISSIONS.filter((p) => p !== "features.manage" && p !== "countries.manage" && p !== "trips.drive");

// The driver only carries batches and scans them at the airport. No money, no prices, no customers.
const DRIVER = ["trips.drive"];

export const READY_ROLES = [
  { key: "super_admin", name: "Super admin", description: "Builds and runs the system. Can do everything.", permissions: ALL_PERMISSIONS, isSuperAdmin: true, allBranches: true },
  { key: "owner", name: "Owner", description: "Sees all branches. Sets prices, workers and settings.", permissions: OWNER, isSuperAdmin: false, allBranches: true },
  { key: "branch_manager", name: "Branch manager", description: "Runs one branch. Makes flight batches and checks money.", permissions: MANAGER, isSuperAdmin: false, allBranches: false },
  { key: "counter_worker", name: "Counter worker", description: "Works at the counter of one branch.", permissions: COUNTER, isSuperAdmin: false, allBranches: false },
  { key: "driver", name: "Driver", description: "Takes flight batches to the airport and brings them back. Works for all branches in his city.", permissions: DRIVER, isSuperAdmin: false, allBranches: false },
];
