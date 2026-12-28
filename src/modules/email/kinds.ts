// The list of all emails to the team, and who can get each one. No database here, so screens can use it too.

export type EmailKind =
  "morning" | "weekly" | "monthly" | "refund" | "money_diff" | "money_open" | "system" | "version" | "login";

type RoleRights = { isSuperAdmin: boolean; allBranches: boolean; permissions: string[] };

type KindDef = {
  key: EmailKind;
  label: string;
  text: string;
  /** Safety emails: nobody can turn them off. */
  always?: boolean;
  /** The feature that must be on. */
  feature?: string;
  /** Does a person with this role get it? */
  for: (r: RoleRights) => boolean;
};

const has = (r: RoleRights, perm: string) => r.permissions.includes(perm);
/** The owner, and every role that sees all branches. Not the super admin: that person runs the system, not the company. */
const office = (r: RoleRights) => r.allBranches && !r.isSuperAdmin;
const branch = (r: RoleRights) => !r.allBranches && !r.isSuperAdmin;

export const EMAIL_KINDS: KindDef[] = [
  {
    key: "morning",
    label: "Morning report",
    text: "Every day at 7:00. The numbers of yesterday.",
    feature: "reports",
    for: (r) => (office(r) || branch(r)) && has(r, "reports.view"),
  },
  {
    key: "weekly",
    label: "Weekly report",
    text: "Every Monday at 7:00. The numbers of last week.",
    feature: "reports",
    for: (r) => office(r) && has(r, "reports.view"),
  },
  {
    key: "monthly",
    label: "Monthly money and VAT report",
    text: "On the first day of the month. The money and the VAT of last month.",
    feature: "reports",
    for: (r) => office(r) && has(r, "reports.view"),
  },
  {
    key: "refund",
    label: "A refund waits for your answer",
    text: "At once, when a branch asks to give money back.",
    for: (r) => office(r) && has(r, "requests.decide"),
  },
  {
    key: "money_diff",
    label: "Money check: the money is not right",
    text: "At once, when the counted money is not the same as in the system.",
    feature: "money_check",
    for: (r) => (office(r) ? has(r, "watchdog.view") : branch(r) && has(r, "moneycheck.do")),
  },
  {
    key: "money_open",
    label: "Money check not confirmed",
    text: "The next morning, when a branch did not confirm its money.",
    feature: "money_check",
    for: (r) => (office(r) ? has(r, "watchdog.view") : branch(r) && has(r, "moneycheck.do")),
  },
  {
    key: "system",
    label: "Backup failed, or a system problem",
    text: "At once, and again when it works.",
    always: true,
    for: (r) => r.isSuperAdmin,
  },
  {
    key: "version",
    label: "A new version is ready",
    text: "When there is an update for the system.",
    for: (r) => r.isSuperAdmin,
  },
  {
    key: "login",
    label: "Login from a new device",
    text: "At once, when someone logs in to your account from a new browser or phone.",
    always: true,
    for: (r) => r.isSuperAdmin || r.allBranches,
  },
];

/** The emails a person with this role can get. */
export const kindsFor = (role: RoleRights) => EMAIL_KINDS.filter((k) => k.for(role));

/** The names of all emails, for the list of sent emails. The last ones are not reports or alerts. */
const NAMES: Record<string, string> = {
  ...Object.fromEntries(EMAIL_KINDS.map((k) => [k.key, k.label])),
  TEST: "Test",
  ADDRESS: "Email address changed",
};
export const emailName = (kind: string) => NAMES[kind] ?? kind;
