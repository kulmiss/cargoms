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
      { key: "loyalty.remove", label: "Remove loyalty discount (set it to 0)" },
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
    group: "Money out",
    perms: [
      { key: "moneyout.view", label: "See costs and money taken to the bank" },
      { key: "moneyout.add", label: "Write down costs and money taken to the bank" },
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
      { key: "requests.ask", label: "Ask for refund or return" },
      { key: "requests.decide", label: "Say yes or no to refunds and returns" },
    ],
  },
  {
    group: "Damage",
    perms: [
      { key: "damage.report", label: "Report damaged items (with photos)" },
      { key: "damage.decide", label: "Decide what to do with damaged items" },
    ],
  },
  {
    group: "Branch supplies",
    perms: [
      { key: "supplies.view", label: "See branch supplies (bags, tape...)" },
      { key: "supplies.ask", label: "Ask for supplies" },
      { key: "supplies.change", label: "Use supplies (tape, pens...) and count them again" },
      { key: "supplies.alerts", label: "Get an alert when supplies are low" },
      { key: "supplies.send", label: "Send supplies to branches and answer asks" },
      { key: "supplies.items", label: "Make the supply list and alert numbers" },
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
      { key: "users.online", label: "See who is logged in now" },
      { key: "roles.manage", label: "Make roles and change permissions" },
      { key: "settings.manage", label: "Change settings and branding" },
      { key: "tax.manage", label: "Change TIN and VAT (tax numbers and percent)" },
      { key: "features.manage", label: "Turn features on and off" },
    ],
  },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.perms.map((p) => p.key));

const COUNTER = [
  "shipments.view",
  "shipments.create",
  "shipments.edit",
  "payments.take",
  "customers.view",
  "batches.view",
  "scan.do",
  "pickup.do",
  "messages.resend",
  "damage.report",
];

const MANAGER = [
  ...COUNTER,
  "shipments.cancel",
  "shipments.discount",
  "loyalty.remove",
  "batches.manage",
  "moneycheck.do",
  "moneycheck.view",
  "moneyout.view",
  "moneyout.add",
  "requests.ask",
  "users.view",
  "users.unlock",
  "activity.view",
  "reports.view",
  "customers.edit",
  "supplies.view",
  "supplies.ask",
  "supplies.change",
  "supplies.alerts",
];

// TIN and VAT start with the super admin only. The super admin can give the right to any role that sees all branches.
const NOT_OWNER = ["features.manage", "countries.manage", "trips.drive", "tax.manage"];
const OWNER = ALL_PERMISSIONS.filter((p) => !NOT_OWNER.includes(p));

// The driver only carries batches and scans them at the airport. No money, no prices, no customers.
const DRIVER = ["trips.drive"];

export const READY_ROLES = [
  {
    key: "super_admin",
    name: "Super admin",
    description: "Builds and runs the system. Can do everything.",
    permissions: ALL_PERMISSIONS,
    isSuperAdmin: true,
    allBranches: true,
  },
  {
    key: "owner",
    name: "Owner",
    description: "Sees all branches. Sets prices, workers and settings.",
    permissions: OWNER,
    isSuperAdmin: false,
    allBranches: true,
  },
  {
    key: "branch_manager",
    name: "Branch manager",
    description: "Runs one branch. Makes flight batches and checks money.",
    permissions: MANAGER,
    isSuperAdmin: false,
    allBranches: false,
  },
  {
    key: "counter_worker",
    name: "Counter worker",
    description: "Works at the counter of one branch.",
    permissions: COUNTER,
    isSuperAdmin: false,
    allBranches: false,
  },
  {
    key: "driver",
    name: "Driver",
    description: "Takes flight batches to the airport and brings them back. Works for all branches in one city.",
    permissions: DRIVER,
    isSuperAdmin: false,
    allBranches: false,
  },
];

// Some permissions cannot be used without another one (the page or list is hidden without it).
// When a role gets the first, it also gets the second.
export const NEEDS: Record<string, string[]> = {
  "shipments.create": ["shipments.view"],
  "shipments.edit": ["shipments.view"],
  "shipments.cancel": ["shipments.view"],
  "shipments.discount": ["shipments.create"],
  "loyalty.remove": ["shipments.create"],
  "payments.take": ["shipments.view"],
  "customers.edit": ["customers.view"],
  "requests.ask": ["shipments.view"],
  "damage.report": ["shipments.view"],
  "moneyout.add": ["moneyout.view"],
  "messages.resend": ["shipments.view"],
  "reports.export": ["reports.view"],
  "users.manage": ["users.view"],
  "users.unlock": ["users.view"],
  "users.logoutAll": ["users.view"],
  "supplies.ask": ["supplies.view"],
  "supplies.change": ["supplies.view"],
  "supplies.alerts": ["supplies.view"],
  "supplies.send": ["supplies.view"],
  "supplies.items": ["supplies.view"],
  "users.online": ["users.view"],
};

/** The permissions, plus everything they need (also what the needed ones need). */
export function withNeeds(perms: string[]): string[] {
  const out = new Set(perms);
  const todo = [...perms];
  while (todo.length) {
    for (const n of NEEDS[todo.pop()!] ?? [])
      if (!out.has(n)) {
        out.add(n);
        todo.push(n);
      }
  }
  return [...out];
}

/** Permissions that are not in "mine". */
export const missingFrom = (perms: string[], mine: string[]) => perms.filter((p) => !mine.includes(p));

// Company-wide rights: they change things for every branch (branches, prices, settings, roles, feature switches)
// or decide money of every branch (refunds). Only a role that sees all branches can have them.
export const COMPANY_PERMS = [
  "branches.manage",
  "countries.manage",
  "prices.manage",
  "settings.manage",
  "tax.manage",
  "roles.manage",
  "features.manage",
  "requests.decide",
  "damage.decide",
  "supplies.send",
  "supplies.items",
];

/** The rights a role really has. A one-branch role never gets company-wide rights (also old roles saved before this rule). */
export function usablePermissions(role: { permissions: string[]; allBranches: boolean; isSuperAdmin: boolean }) {
  if (role.isSuperAdmin || role.allBranches) return role.permissions;
  return role.permissions.filter((p) => !COMPANY_PERMS.includes(p));
}

/** Strong accounts need the second login code (authenticator app): the super admin, and every role that sees all branches. */
export function needsTwoStepRole(role: { allBranches: boolean; isSuperAdmin: boolean }) {
  return role.isSuperAdmin || role.allBranches;
}

/** Rights anyone who may make roles can give, even without having them: the driver right (the owner gives the Driver role too). */
export const ALWAYS_GIVABLE = ["trips.drive"];

/** Can this person give (or change a role with) these rights? Only rights they have themselves, plus the driver right. */
export function canGiveAll(actor: { isSuperAdmin: boolean; permissions: string[] }, perms: string[]) {
  return actor.isSuperAdmin || perms.every((p) => actor.permissions.includes(p) || ALWAYS_GIVABLE.includes(p));
}

/** Company-wide rights in a role that does not see all branches (not allowed). */
export const companyPermsInBranchRole = (perms: string[], allBranches: boolean) =>
  allBranches ? [] : perms.filter((p) => COMPANY_PERMS.includes(p));

/** The easy name of a permission, like "Add and change branches". */
export const permLabel = (key: string) =>
  PERMISSION_GROUPS.flatMap((g) => g.perms).find((p) => p.key === key)?.label ?? key;

/** Not a real right: no role can have it. The super admin may do everything, so only that person passes this check. */
export const ONLY_SUPER_ADMIN = "only-super-admin";
