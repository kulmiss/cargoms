"use client";
// Used by more than one part of the shipment screen.
import { SHIPMENT_STATUS } from "@/lib/status";
import { Badge } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";

export type Shipment = ApiData<typeof ShipmentsOneGet>["shipment"];

export function StatusBadge({ status, late, notPickedUp }: { status: string; late?: boolean; notPickedUp?: boolean }) {
  const s = SHIPMENT_STATUS[status] ?? { label: status, color: "gray" as const };
  if (notPickedUp && status === "READY")
    return (
      <Badge color="red" dot>
        Not picked up
      </Badge>
    );
  if (late && ["AT_AIRPORT", "FLYING", "ARRIVED", "IN_BATCH", "SAVED"].includes(status))
    return (
      <Badge color="red" dot>
        Late · {s.label}
      </Badge>
    );
  return (
    <Badge color={s.color} dot>
      {s.label}
    </Badge>
  );
}

/** Phone: name and phone number on the left, Call and WhatsApp on the right. */
export const PERSON = "max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-2";

/** After a save that did not work: load the shipment again. */
export type OnFail = () => Promise<Shipment | undefined>;
