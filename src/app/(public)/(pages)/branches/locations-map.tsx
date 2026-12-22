"use client";
import dynamic from "next/dynamic";
import { memo } from "react";

// The branch map loads only in the browser (it needs the window).
const BranchMap = dynamic(() => import("@/components/branch-map"), {
  ssr: false,
  loading: () => <div className="h-80 animate-pulse rounded-lg bg-slate-100" />,
});

type B = { id: string; name: string; lat: number | null; lng: number | null; city: { name: string } };

// "memo": typing in the search box must not draw the map again.
export const LocationsMap = memo(function LocationsMap({ branches }: { branches: B[] }) {
  return <BranchMap branches={branches.map((b) => ({ ...b, active: true }))} routes={[]} />;
});
