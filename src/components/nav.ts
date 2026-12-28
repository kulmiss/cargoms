import {
  Home,
  PackagePlus,
  Package,
  HandHelping,
  ScanLine,
  PlaneLanding,
  Plane,
  Wallet,
  Users,
  MessageSquare,
  BarChart3,
  ShieldAlert,
  ScrollText,
  Building2,
  Tags,
  UserCog,
  KeyRound,
  Settings,
  ToggleRight,
  Inbox,
  Bell,
  AlertTriangle,
  Truck,
  BookOpen,
  Radio,
  Boxes,
  Banknote,
  PanelsTopLeft,
  DatabaseBackup,
} from "lucide-react";
import { ONLY_SUPER_ADMIN } from "@/lib/permissions";

export type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
  perm?: string | string[];
  feature?: string;
  key?: string;
};
export type NavGroup = { label: string; items: NavItem[] };

// The side menu. "New shipment" is the big blue button on top of the menu (see shell.tsx).
export const NAV: NavGroup[] = [
  {
    label: "Shipments",
    items: [
      { href: "/", label: "Home", icon: Home },
      { href: "/shipments/new", label: "New shipment", icon: PackagePlus, perm: "shipments.create", key: "N" },
      { href: "/shipments", label: "Shipments", icon: Package, perm: "shipments.view" },
      { href: "/pickup", label: "Pick up", icon: HandHelping, perm: "pickup.do", feature: "pickup" },
      { href: "/customers", label: "Customers", icon: Users, perm: "customers.view", feature: "customers" },
      {
        href: "/damage",
        label: "Damage",
        icon: AlertTriangle,
        perm: ["damage.report", "damage.decide"],
        feature: "damage",
      },
    ],
  },
  {
    label: "Moving goods",
    items: [
      { href: "/trips", label: "My trips", icon: Truck, perm: "trips.drive", feature: "drivers" },
      { href: "/scan", label: "Scan", icon: ScanLine, perm: ["scan.do", "trips.drive"], feature: "scan" },
      {
        href: "/incoming",
        label: "Coming to my branch",
        icon: PlaneLanding,
        perm: "batches.view",
        feature: "incoming",
      },
      {
        href: "/batches",
        label: "Flight batches",
        icon: Plane,
        perm: ["batches.view", "batches.manage"],
        feature: "batches",
      },
      { href: "/supplies", label: "Branch supplies", icon: Boxes, perm: "supplies.view", feature: "supplies" },
    ],
  },
  {
    label: "Money",
    items: [
      {
        href: "/money-check",
        label: "Money check",
        icon: Wallet,
        perm: ["moneycheck.do", "moneycheck.view"],
        feature: "money_check",
      },
      { href: "/money-out", label: "Money out", icon: Banknote, perm: "moneyout.view", feature: "money_out" },
      {
        href: "/requests",
        label: "Refunds and returns",
        icon: Inbox,
        perm: ["requests.decide", "requests.ask"],
        feature: "requests",
      },
    ],
  },
  {
    label: "Reports and alerts",
    items: [
      { href: "/reports", label: "Reports", icon: BarChart3, perm: "reports.view", feature: "reports" },
      { href: "/messages", label: "Messages", icon: MessageSquare, perm: "messages.view", feature: "messages" },
      { href: "/watchdog", label: "Watchdog", icon: ShieldAlert, perm: "watchdog.view", feature: "watchdog" },
      { href: "/activity", label: "Activity Log", icon: ScrollText, perm: "activity.view", feature: "activity" },
      { href: "/alerts", label: "Alerts", icon: Bell },
    ],
  },
  {
    label: "Setup",
    items: [
      { href: "/places", label: "Branches", icon: Building2, perm: ["branches.manage", "countries.manage"] },
      { href: "/prices", label: "Prices", icon: Tags, perm: "prices.manage" },
      { href: "/workers", label: "Workers", icon: UserCog, perm: "users.view" },
      { href: "/workers/online", label: "Online now", icon: Radio, perm: "users.online" },
      { href: "/roles", label: "Roles", icon: KeyRound, perm: "roles.manage" },
      { href: "/settings", label: "Settings", icon: Settings, perm: ["settings.manage", "tax.manage"] },
      { href: "/website", label: "Landing page", icon: PanelsTopLeft, perm: ONLY_SUPER_ADMIN },
      { href: "/system", label: "Update and backup", icon: DatabaseBackup, perm: ONLY_SUPER_ADMIN },
      { href: "/features", label: "Feature Switches", icon: ToggleRight, perm: "features.manage" },
    ],
  },
  {
    label: "Help",
    items: [
      // Everyone can open Help. It shows only the help for the worker's own role.
      { href: "/help", label: "Help", icon: BookOpen },
    ],
  },
];
