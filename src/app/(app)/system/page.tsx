"use client";
import useSWR from "swr";
import type { ApiData } from "@/lib/api-types";
import { fetcher } from "@/lib/client";
import type { GET } from "@/app/api/v1/system/route";
import { useApp } from "@/components/app-context";
import { Alert, PageHeader, Skeleton } from "@/components/ui";
import { BackupCard } from "@/modules/system/ui/backup-card";
import { UpdateCard } from "@/modules/system/ui/update-card";

// The super admin updates the system here, and makes one file with everything.
export default function SystemPage() {
  const { user } = useApp();
  const { data, mutate } = useSWR<ApiData<typeof GET>>(user.isSuperAdmin ? "/system" : null, fetcher, {
    // Quick while something runs, else slow.
    refreshInterval: (d) =>
      d && !d.demo && (d.update.checking || d.update.work.state === "working" || d.backup.work.state === "working")
        ? 2000
        : 20_000,
  });
  if (!user.isSuperAdmin) return <Alert kind="warn">Only the super admin can use this page.</Alert>;
  const reload = () => void mutate();
  return (
    <div>
      <PageHeader title="Update and backup" sub="Get the new version of the system, and keep a copy of everything." />
      {!data ? (
        <div className="card">
          <Skeleton rows={6} />
        </div>
      ) : data.demo ? (
        <Alert kind="info">This page does not work on the demo website.</Alert>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <UpdateCard data={data.update} reload={reload} />
          <BackupCard data={data.backup} reload={reload} />
        </div>
      )}
    </div>
  );
}
