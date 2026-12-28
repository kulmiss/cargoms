"use client";
// Used by more than one part of the shipment screen.
import { SHIPMENT_STATUS } from "@/lib/status";
import { lateText } from "@/lib/late";
import { Badge } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";

export type Shipment = ApiData<typeof ShipmentsOneGet>["shipment"];

export function StatusBadge({
  status,
  late,
  normalEndAt,
  long,
  lost,
  notPickedUp,
}: {
  status: string;
  late?: boolean;
  /** Late items: when the normal time ended. */
  normalEndAt?: string | null;
  /** "3 days 4 hours late" on a big screen. Lists and phones always say "3d 4h late". */
  long?: boolean;
  /** Every box is lost. */
  lost?: boolean;
  notPickedUp?: boolean;
}) {
  const s = SHIPMENT_STATUS[status] ?? { label: status, color: "gray" as const };
  if (notPickedUp && status === "READY")
    return (
      <Badge color="red" dot>
        Not picked up
      </Badge>
    );
  if (lost)
    return (
      <Badge color="red" dot>
        Lost
      </Badge>
    );
  if (late && ["AT_AIRPORT", "FLYING", "ARRIVED", "IN_BATCH", "SAVED"].includes(status))
    return (
      <Badge color="red" dot>
        {long && <span className="max-sm:hidden">{lateText(normalEndAt)}</span>}
        <span className={long ? "sm:hidden" : undefined}>{lateText(normalEndAt, true)}</span> · {s.label}
      </Badge>
    );
  return (
    <Badge color={s.color} dot>
      {s.label}
    </Badge>
  );
}

/** Phone: name and phone number on the left, Call and WhatsApp on the right. Very small phone: under each other. */
export const PERSON = "max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-2 max-[22.4rem]:flex-wrap";

/** After a save that did not work: load the shipment again. */
export type OnFail = () => Promise<Shipment | undefined>;
