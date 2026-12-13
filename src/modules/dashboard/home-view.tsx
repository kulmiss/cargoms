"use client";
import Link from "next/link";
import { PackagePlus, Building2, UserCog, Tags, Settings } from "lucide-react";
import { useApp } from "@/components/app-context";
import { PageHeader } from "@/components/ui";

// Home page. Different for each role. Grows in later phases.
export default function HomeView() {
  const { user, can, branding } = useApp();
  const links = [
    can("shipments.create") && { href: "/shipments/new", label: "New shipment", icon: PackagePlus },
    can("branches.manage") && { href: "/places", label: "Branches", icon: Building2 },
    can("users.view") && { href: "/workers", label: "Workers", icon: UserCog },
    can("prices.manage") && { href: "/prices", label: "Prices", icon: Tags },
    can("settings.manage") && { href: "/settings", label: "Settings", icon: Settings },
  ].filter(Boolean) as { href: string; label: string; icon: typeof PackagePlus }[];
  return (
    <div>
      <PageHeader title={`Hello, ${user.name.split(" ")[0]}`} sub={user.branchName ? `${user.roleName} · ${user.branchName}` : `${user.roleName} · ${branding.name}`} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="card flex flex-col items-start gap-3 p-4 transition hover:border-brand">
            <l.icon className="h-6 w-6 text-brand" />
            <span className="font-medium">{l.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
