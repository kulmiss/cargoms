"use client";
import { useState } from "react";
import useSWR from "swr";
import { api, fetcher, errorText } from "@/lib/client";
import { Button, Field, Modal, Select, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as DriversGet } from "@/app/api/v1/drivers/route";

/** Pick the driver of a batch. side OUT = to the airport, IN = from the arrival airport. */
export function PickDriver({
  batchId,
  cityId,
  side,
  current,
  onClose,
  onSaved,
}: {
  batchId: string;
  cityId: string;
  side: "OUT" | "IN";
  current: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { data } = useSWR<ApiData<typeof DriversGet>>(`/drivers?cityId=${cityId}`, fetcher);
  const [driverId, setDriverId] = useState(current ?? "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async () => {
    setBusy(true);
    try {
      await api(`/batches/${batchId}/driver`, { body: { side, driverId: driverId || null } });
      toast.ok("Driver saved.");
      onSaved();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={side === "OUT" ? "Driver to the airport" : "Driver from the airport"}
      cancel
      footer={
        <Button loading={busy} onClick={save}>
          Save
        </Button>
      }
    >
      <Field
        label="Driver"
        hint={
          side === "OUT"
            ? "He takes the batch from the branch to the airport and scans each box there."
            : "He collects the batch at the airport, scans each box there, and brings it to the branches."
        }
      >
        <Select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
          <option value="">— No driver —</option>
          {data?.drivers?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </Field>
      {data && !data.drivers.length && (
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
          There is no driver in this city yet. Add a worker with the role "Driver" on the Workers page.
        </p>
      )}
    </Modal>
  );
}

/** The driver list for a city, for forms. */
export function useDrivers(cityId?: string | null, enabled = true) {
  return useSWR<ApiData<typeof DriversGet>>(enabled && cityId ? `/drivers?cityId=${cityId}` : null, fetcher);
}
