import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";

const Schema = z.object({
  note: z.string().trim().min(3, "Please write why not.").max(500, "The note is too long (500 letters max)."),
});

// The owner says no to an ask. (To say yes, the owner gives the supplies: POST /supplies/sends with askId.)
export const POST = route({ perm: "supplies.send", feature: "supplies" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const won = await db.supplyAsk.updateMany({
    where: { id: params.id, status: "WAITING" },
    data: { status: "NO", answeredBy: user.name, answeredAt: new Date(), answerNote: d.note },
  });
  if (!won.count) fail(409, "This ask was already answered. Please open the list again.");
  const a = await db.supplyAsk.findUniqueOrThrow({ where: { id: params.id } });
  await logActivity({
    user,
    action: "supply.ask_no",
    entity: "supply_ask",
    entityId: a.id,
    summary: `Said no to a supply ask: ${d.note}`,
    branchId: a.branchId,
  });
  await addAlert({
    type: "supply_ask_no",
    level: "info",
    title: "The answer to your supply ask is no",
    body: d.note,
    link: "/supplies?tab=asks",
    branchId: a.branchId,
    permission: "supplies.ask",
  });
  return { ok: true };
});
