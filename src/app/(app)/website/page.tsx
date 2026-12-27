"use client";
import { useEffect } from "react";
import useSWR from "swr";
import { useApp } from "@/components/app-context";
import { Alert, Skeleton } from "@/components/ui";
import { readWebsite, type Website } from "@/modules/website/ui/use-draft";
import { WebsiteEditor } from "@/modules/website/ui/editor";

// The super admin changes the landing page of the customer website here.
export default function WebsitePage() {
  const { user } = useApp();
  const { data, mutate } = useSWR<Website>(user.isSuperAdmin ? "/website" : null, readWebsite, {
    revalidateOnFocus: false,
    dedupingInterval: 0, // someone who leaves and comes back at once needs a new answer, not the one of a second ago
  });
  // Next time this page opens, it reads the draft again.
  useEffect(() => () => void mutate(undefined, false), [mutate]);
  if (!user.isSuperAdmin) return <Alert kind="warn">Only the super admin can use this page.</Alert>;
  return data ? <WebsiteEditor start={data} /> : <Skeleton />;
}
