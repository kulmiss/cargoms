import { redirect, notFound } from "next/navigation";
import { getCurrentUser, can } from "@/lib/auth";
import { insideText } from "@/lib/item-tag";
import { db } from "@/lib/db";
import { isLost } from "@/lib/lost";
import { getSettings } from "@/lib/settings";
import { formatDate } from "@/lib/dates";
import { toNum } from "@/lib/money";
import { loadBatch } from "@/modules/batches/service";
import { driverNames } from "@/modules/drivers/service";
import { PrintButton } from "./print-button";

export const dynamic = "force-dynamic";
export const metadata = { title: "Item list" };

// Printed item list (manifest) that goes with the batch.
export default async function ManifestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // The item list is for people who may see flight batches.
  if (!can(user, "batches.view") && !can(user, "batches.manage")) notFound();
  const { id } = await params;
  const { batch, toCity, isOrigin } = await loadBatch(id, user).catch(() => notFound());
  const st = await getSettings();
  const found = await db.shipment.findMany({
    where: {
      batchId: batch.id,
      status: { not: "CANCELLED" },
      ...(isOrigin || user.allBranches ? {} : { destBranchId: user.branchId ?? "__none__" }),
    },
    orderBy: { code: "asc" },
    include: { boxes: { orderBy: { number: "asc" } }, destBranch: true },
  });
  // A lost box is not in the plane (a trip back of an item with a lost box).
  const items = found.map((s) => ({ ...s, of: s.boxes.length, boxes: s.boxes.filter((b) => !isLost(b)) }));
  const tz = batch.branch.city.country.timeZone;
  const drivers = await driverNames([batch.driverOutId, batch.driverInId]);
  const totalBoxes = items.reduce((t, s) => t + s.boxes.length, 0);
  const totalKg = items.reduce((t, s) => t + s.boxes.reduce((x, b) => x + (b.weightKg ? toNum(b.weightKg) : 0), 0), 0);
  return (
    <main className="min-h-screen bg-white p-3 text-black sm:p-6">
      <style>
        {
          "@page { size: A4; margin: 12mm; } @media print { body * { visibility: visible !important; } .print-area { position: static !important; } }"
        }
      </style>
      <PrintButton />
      <div className="print-area mx-auto max-w-4xl text-sm">
        <div className="flex items-start justify-between border-b-2 border-black pb-2">
          <div>
            <h1 className="text-xl font-bold">{st.branding.name} — Item list (manifest)</h1>
            <div>
              {batch.branch.name}, {batch.branch.city.name} → {toCity.name} ({toCity.code})
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-lg font-bold">{batch.code}</div>
            <div>
              Flight: <b>{batch.flightNumber || "________"}</b>
            </div>
            <div>
              Air waybill: <b>{batch.awbNumber || "________"}</b>
            </div>
            {batch.driverOutId && (
              <div>
                Driver: <b>{drivers[batch.driverOutId]}</b>
              </div>
            )}
            <div>{formatDate(new Date(), { timeZone: tz, calendar: st.calendar, time: true })}</div>
          </div>
        </div>
        {/* On a phone the list is small, so all columns fit. On paper it has the normal size. */}
        <table className="mt-3 w-full border-collapse max-sm:text-[10px] max-sm:leading-tight print:text-sm [&_td]:px-1 [&_th]:px-1">
          <thead>
            <tr className="border-b border-black text-left">
              <th className="py-1">#</th>
              <th>Code</th>
              <th>Box</th>
              <th className="max-sm:hidden print:table-cell">Box code</th>
              <th>What is inside</th>
              <th>kg</th>
              <th>Pickup branch</th>
              <th>Check</th>
            </tr>
          </thead>
          <tbody>
            {items.flatMap((s, i) =>
              s.boxes.map((b, j) => (
                <tr key={b.id} className="border-b border-gray-300">
                  <td className="py-1">{j === 0 ? i + 1 : ""}</td>
                  <td className="whitespace-nowrap font-mono">{j === 0 ? s.code : ""}</td>
                  <td>
                    {b.number}/{s.of}
                  </td>
                  <td className="whitespace-nowrap font-mono max-sm:hidden print:table-cell">
                    {s.code}-{b.number}
                  </td>
                  <td className="[overflow-wrap:anywhere]">{insideText(b)}</td>
                  <td>{b.weightKg ? toNum(b.weightKg) : ""}</td>
                  <td>{j === 0 ? s.destBranch.name : ""}</td>
                  <td>☐</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
        <div className="mt-3 flex justify-between border-t-2 border-black pt-2 font-semibold">
          <span>Items: {items.length}</span>
          <span>Boxes: {totalBoxes}</span>
          <span>Weight (known): {Math.round(totalKg * 10) / 10} kg</span>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-10">
          <div className="border-t border-black pt-1">Given by (branch)</div>
          <div className="border-t border-black pt-1">Received by (airline)</div>
        </div>
      </div>
    </main>
  );
}
