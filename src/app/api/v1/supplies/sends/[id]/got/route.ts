import { z } from "zod";
import { route, body, fail } from "@/lib/api";
import { db } from "@/lib/db";
import { canSeeBranch } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { addAlert } from "@/lib/alerts";
import { changeCount, readLines } from "@/modules/supplies/service";

const Schema = z.object({
  // How many really came, per supply. Not given = all that was sent.
  got: z.array(z.object({ itemId: z.string(), qty: z.coerce.number().int("Please type whole numbers.").min(0, "The number cannot be below 0.").max(100000) })).max(50).default([]),
  note: z.string().trim().max(500, "The note is too long (500 letters max).").default(""),
});

// The branch says "we got them". Now the counts go up.
export const POST = route({ perm: "supplies.receive", feature: "supplies" }, async ({ req, user, params }) => {
  const d = await body(req, Schema);
  const s = await db.supplySend.findUnique({ where: { id: params.id } });
  if (!s || !canSeeBranch(user, s.branchId)) fail(404, "Not found.");
  const send = s!;
  const lines = readLines(send.lines).map((l) => {
    const g = d.got.find((x) => x.itemId === l.itemId);
    return { ...l, got: g ? g.qty : l.qty };
  });
  const short = lines.filter((l) => l.got !== l.qty);
  if (short.length && d.note.length < 3) fail(400, "The numbers are not the same as what was sent. Please write a short note why.");
  await db.$transaction(async (tx) => {
    const won = await tx.supplySend.updateMany({ where: { id: send.id, status: "ON_THE_WAY" }, data: { status: "GOT", lines, gotById: user.id, gotByName: user.name, gotAt: new Date(), gotNote: d.note } });
    if (!won.count) fail(409, "This was already done, or the owner cancelled it. Please open the list again.");
    for (const l of lines) if (l.got > 0) await changeCount(tx, { itemId: l.itemId, branchId: send.branchId, kind: "GOT", qty: l.got, reason: d.note, sendId: send.id, user });
  });
  const branch = await db.branch.findUnique({ where: { id: send.branchId }, select: { name: true } });
  await logActivity({ user, action: "supply.got", entity: "supply_send", entityId: send.id, summary: `${branch?.name ?? "Branch"} got the supplies${short.length ? ` (not the same numbers: ${d.note})` : ""}`, after: { lines }, branchId: send.branchId });
  if (short.length) await addAlert({ type: "supply_short", level: "warn", title: `${branch?.name ?? "A branch"} got different numbers of supplies`, body: d.note, link: "/supplies", branchId: null, permission: "supplies.send" });
  return { ok: true };
});
