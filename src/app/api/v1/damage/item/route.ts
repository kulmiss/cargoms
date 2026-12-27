import { route, query, fail } from "@/lib/api";
import { insideText } from "@/lib/item-tag";
import { db } from "@/lib/db";
import { can } from "@/lib/auth";
import { isOn } from "@/lib/features";
import { parseScan } from "@/modules/scan/parse";
import { DAMAGE_STEPS_CLOSED, damageItemSelect, mayReportDamage } from "@/modules/damage/service";

// One item and its boxes, to fill the "Report damage" window. Used by drivers (My trips, Scan),
// who cannot open shipments. Box code (ADD-48213-1), item code, or a scanned sticker.
export const GET = route({ perm: ["damage.report", "trips.drive"], feature: "damage" }, async ({ req, user }) => {
  const p = parseScan(query(req).get("code") ?? "");
  if (!p) fail(400, "Please type a box code, like ADD-48213-1.");
  const s = await db.shipment.findUnique({ where: { code: p!.code }, select: damageItemSelect });
  if (!s || !mayReportDamage(user, s, await isOn("drivers"))) fail(404, "This item is not in your batches.");
  const sh = s!;
  if (DAMAGE_STEPS_CLOSED.includes(sh.status))
    fail(400, "This item is picked up, cancelled or returned. You can report damage only before pick up.");
  // A driver sees box numbers only, not what is inside (that stays with the branch).
  const inside = can(user, "shipments.view");
  return {
    shipment: {
      id: sh.id,
      code: sh.code,
      status: sh.status,
      box: p!.box,
      boxes: sh.boxes.map((b) => ({ id: b.id, number: b.number, description: inside ? insideText(b) : "" })),
    },
  };
});
