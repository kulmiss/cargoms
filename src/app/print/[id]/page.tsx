import { redirect, notFound } from "next/navigation";
import { cookies } from "next/headers";
import type { CSSProperties } from "react";
import { getCurrentUser, canSeeBranch, can } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { NO_MORE_TO_PAY } from "@/lib/status";
import { isLost } from "@/lib/lost";
import { formatDate } from "@/lib/dates";
import { formatMoney, round2, toNum } from "@/lib/money";
import { loadShipment, itemNames } from "@/modules/shipments/service";
import { trackLink } from "@/modules/messages/notify";
import { PrintBar } from "./print-bar";
import { PRINT_SIZE_COOKIE } from "@/lib/print-size";
import { qrPath } from "@/lib/qr";

export const dynamic = "force-dynamic";
export const metadata = { title: "Print" };

// Receipt for the sender, and one QR sticker for each box.
// Two sizes: label printer (100 x 150 mm) and A4 paper.
export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ doc?: string; size?: string; go?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // The receipt shows names, phones and money: only people who may see shipments (not drivers).
  if (!can(user, "shipments.view")) notFound();
  if (!(await isOn("printing"))) return <p className="p-6">Printing is turned off.</p>;
  const { id } = await params;
  const sp = await searchParams;
  // "all" = the receipt and the stickers together (one press of Print).
  const doc = sp.doc === "stickers" ? "stickers" : sp.doc === "all" ? "all" : "receipt";
  // The paper picked last time on this computer (each computer has its own printer).
  const size = (sp.size ?? (await cookies()).get(PRINT_SIZE_COOKIE)?.value) === "a4" ? "a4" : "label";
  const raw = await loadShipment(id);
  const s = raw ? itemNames(raw) : null;
  if (!s || !(canSeeBranch(user, s.originBranchId) || canSeeBranch(user, s.destBranchId))) notFound();
  // When tracking is turned off, the QR code holds only the box code: our scanner reads both.
  const [st, tracking] = await Promise.all([getSettings(), isOn("tracking")]);
  const creator = await db.user.findUnique({ where: { id: s.createdById }, select: { name: true } });
  const b = st.branding;
  // A lost box is not in the trip back, so it needs no new sticker.
  const stickers = s.returnOfId ? s.boxes.filter((x) => !isLost(x)) : s.boxes;
  const tz = s.originBranch.city.country.timeZone;
  const when = formatDate(s.createdAt, { timeZone: tz, calendar: st.calendar, time: true });
  const paid = s.payments.reduce((t, p) => t + toNum(p.amount), 0);
  const due = round2(toNum(s.total) - paid);
  // How it was paid: each way once, and not a way whose money was all given back.
  // Before, an item with a price that changed said "Paid with: Cash, Cash", also when all of the money went back.
  const ways = new Map<string, number>();
  for (const p of s.payments) ways.set(p.paymentType.name, (ways.get(p.paymentType.name) ?? 0) + toNum(p.amount));
  const paidWith = [...ways].filter(([, sum]) => round2(sum) > 0).map(([name]) => name);
  // Before, the paper of a cancelled item looked like a good receipt, and said "NOT PAID" when the money was given back.
  const cancelled = s.status === "CANCELLED";
  const nothingToPay = toNum(s.total) === 0 || (NO_MORE_TO_PAY.includes(s.status) && paid <= 0);
  const hasWeight = s.boxes.some((bx) => toNum(bx.weightKg) > 0);

  const pageCss = size === "label" ? "@page { size: 100mm 150mm; margin: 4mm; }" : "@page { size: A4; margin: 12mm; }";

  // On a phone the paper is wider than the screen. The picture of it is made smaller there; the print is not changed.
  const steps: [number, number][] =
    size === "label"
      ? [
          [385, 0.84],
          [325, 0.68],
        ]
      : [
          [810, 0.76],
          [620, 0.48],
          [385, 0.4],
          [325, 0.34],
        ];
  const smaller = steps
    .map(([w, z]) => `@media screen and (max-width: ${w}px) { .print-area { zoom: ${z}; } }`)
    .join(" ");

  return (
    <main className="min-h-screen bg-slate-200 py-6 text-black print:bg-white print:py-0">
      <style>{`${pageCss} ${smaller} @media print { .print-area { position: static !important; } body * { visibility: visible !important; } } .sheet { background: white; }`}</style>
      <h1 className="sr-only">Print {s.code}</h1>
      <PrintBar id={s.id} doc={doc} size={size} code={s.code} go={sp.go === "1"} />
      <div className="print-area mx-auto" style={{ width: size === "label" ? "100mm" : "210mm" }}>
        {doc !== "stickers" && (
          <div
            className="sheet mx-auto p-[5mm] text-[11px] leading-snug shadow print:shadow-none"
            style={{
              width: size === "label" ? "100mm" : "190mm",
              // Together with the stickers: a bit shorter than the paper, so no empty page comes between them.
              minHeight: size === "label" ? (doc === "all" ? "140mm" : "150mm") : undefined,
              fontSize: size === "a4" ? 13 : 11,
              breakAfter: doc === "all" ? "page" : undefined,
            }}
          >
            <div className="flex items-center gap-2 border-b border-black pb-2">
              {b.logoUrl && <img src={b.logoUrl} alt="" className="h-10 w-10 object-contain" />}
              <div className="min-w-0 flex-1">
                <div className="text-base font-bold">{b.name}</div>
                <div className="text-[10px]">
                  {s.originBranch.name}, {s.originBranch.city.name} · {s.originBranch.phone}
                </div>
                {/* The numbers saved with the item, not the ones of now: an old receipt stays the same. */}
                {s.tin && <div className="text-[10px]">TIN: {s.tin}</div>}
                {s.vatNo && <div className="text-[10px]">VAT number: {s.vatNo}</div>}
              </div>
              <div className="text-right text-[10px]">
                RECEIPT
                <br />
                {when}
              </div>
            </div>
            {cancelled && (
              <div className="mt-2 border-2 border-black py-1 text-center text-lg font-bold">CANCELLED</div>
            )}
            <div className="mt-2 flex items-center gap-3">
              <Qr text={tracking ? trackLink(s.code) : s.code} className="h-20 w-20 shrink-0" />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <div className="text-[10px]">{tracking ? "Tracking and pickup code" : "Pickup code"}</div>
                <div className="font-mono text-2xl font-bold tracking-wider">{s.code}</div>
                <div className="text-[10px]">
                  Pick up at:{" "}
                  <b>
                    {s.destBranch.name}, {s.destBranch.city.name}
                  </b>
                </div>
                <div className="text-[10px]">
                  {s.destBranch.address} {s.destBranch.phone}
                </div>
              </div>
            </div>
            <table className="mt-2 w-full">
              <tbody>
                <tr>
                  <td className="pr-2 align-top text-[10px]">Sender</td>
                  <td className="[overflow-wrap:anywhere]">
                    <b>{s.sender.name}</b> · <span className="whitespace-nowrap">{s.sender.phone}</span>
                  </td>
                </tr>
                <tr>
                  <td className="pr-2 align-top text-[10px]">Receiver</td>
                  <td className="[overflow-wrap:anywhere]">
                    <b>{s.receiver.name}</b> · <span className="whitespace-nowrap">{s.receiver.phone}</span>
                  </td>
                </tr>
              </tbody>
            </table>
            <table className="mt-2 w-full border-t border-black">
              <thead>
                <tr className="text-left text-[10px]">
                  <th>Item</th>
                  {hasWeight && <th className="px-3">kg</th>}
                  <th className="text-right">Price</th>
                </tr>
              </thead>
              <tbody>
                {s.boxes.map((bx) => (
                  <tr key={bx.id} className="border-t border-dotted border-gray-400 align-top">
                    {/* Never the extra text: it is only for workers. Old boxes have no tags. */}
                    <td className="[overflow-wrap:anywhere]">
                      {[`Item ${bx.number}`, bx.tagNames.join(", ")].filter(Boolean).join(" - ")}
                    </td>
                    {hasWeight && <td className="whitespace-nowrap px-3">{bx.weightKg ? toNum(bx.weightKg) : ""}</td>}
                    <td className="whitespace-nowrap text-right">{formatMoney(bx.price, s.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 border-t border-black pt-1">
              {toNum(s.loyaltyDiscount) > 0 && (
                <div className="flex justify-between">
                  <span>Loyalty discount ({s.loyaltyPercent}%)</span>
                  <span>− {formatMoney(s.loyaltyDiscount, s.currency)}</span>
                </div>
              )}
              {toNum(s.discount) > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>− {formatMoney(s.discount, s.currency)}</span>
                </div>
              )}
              {toNum(s.vat) > 0 && (
                <>
                  <div className="flex justify-between">
                    <span>Price before VAT</span>
                    <span>{formatMoney(round2(toNum(s.total) - toNum(s.vat)), s.currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>VAT ({toNum(s.vatPercent)}%)</span>
                    <span>{formatMoney(s.vat, s.currency)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-sm font-bold">
                <span>TOTAL</span>
                <span>{formatMoney(s.total, s.currency)}</span>
              </div>
              <div className="flex justify-between">
                {/* A free item (a trip back to the sender, or a price of 0) has nothing to pay: never "NOT PAID". */}
                <span>
                  {NO_MORE_TO_PAY.includes(s.status) && nothingToPay
                    ? cancelled
                      ? "This item was cancelled"
                      : "This item goes back to the sender"
                    : toNum(s.total) === 0
                      ? s.returnOfId
                        ? "Trip back to the sender"
                        : "Free"
                      : paid > 0
                        ? s.payer === "SENDER"
                          ? "Paid by sender"
                          : "Paid by receiver"
                        : s.payer === "SENDER"
                          ? "Sender pays"
                          : "Receiver pays at pickup"}
                </span>
                <span>{nothingToPay ? "Nothing to pay" : paid > 0 ? formatMoney(paid, s.currency) : "NOT PAID"}</span>
              </div>
              {/* The price went up after a part was paid. Before, only the paid money showed, like all of it was paid. */}
              {paid > 0 && due > 0 && !NO_MORE_TO_PAY.includes(s.status) && (
                <div className="flex justify-between font-bold">
                  <span>Still to pay</span>
                  <span>{formatMoney(due, s.currency)}</span>
                </div>
              )}
              {paidWith.length > 0 && <div className="text-[10px]">Paid with: {paidWith.join(", ")}</div>}
            </div>
            <div className="mt-2 border-t border-black pt-1 text-[10px]">
              {!cancelled && <p>The receiver must bring this code and an ID card to pick up.</p>}
              {tracking && <p>Check your item: {trackLink(s.code).replace(/^https?:\/\//, "")}</p>}
              <p>Served by: {creator?.name ?? user.name}</p>
            </div>
          </div>
        )}
        {doc !== "receipt" && (
          <div
            className={
              size === "a4"
                ? "sheet grid grid-cols-2 gap-[4mm] p-[2mm] shadow print:shadow-none"
                : "space-y-4 print:space-y-0"
            }
          >
            {stickers.map((bx, i) => (
              <div
                key={bx.id}
                className={
                  size === "label"
                    ? "sheet mx-auto flex flex-col items-center justify-between p-[4mm] shadow print:shadow-none"
                    : "flex flex-col items-center border border-dashed border-gray-400 p-[4mm]"
                }
                style={
                  size === "label"
                    ? {
                        width: "100mm",
                        // A little less than the paper (150 mm minus the edges), so nothing spills on an empty label.
                        height: "141mm",
                        breakAfter: i < stickers.length - 1 ? "page" : undefined,
                      }
                    : { height: "64mm" }
                }
              >
                <div className="w-full text-center">
                  <div className="text-xs font-bold">{b.name}</div>
                </div>
                <Qr
                  text={tracking ? `${trackLink(s.code)}?b=${bx.number}` : `${s.code}-${bx.number}`}
                  style={{ width: size === "label" ? "62mm" : "34mm", height: size === "label" ? "62mm" : "34mm" }}
                />
                <div className="text-center">
                  <div className="font-mono font-bold tracking-wider" style={{ fontSize: size === "label" ? 30 : 18 }}>
                    {s.code}
                  </div>
                  <div style={{ fontSize: size === "label" ? 18 : 12 }}>
                    Box <b>{bx.number}</b> of {s.boxes.length} ·{" "}
                    <span className="font-mono">
                      {s.code}-{bx.number}
                    </span>
                  </div>
                </div>
                <div
                  className="w-full border-t border-black pt-1 text-center"
                  style={{ fontSize: size === "label" ? 16 : 11 }}
                >
                  <b>{s.destBranch.city.code}</b> · {s.destBranch.name}
                  <div style={{ fontSize: size === "label" ? 12 : 9 }}>
                    From {s.originBranch.city.code} · {formatDate(s.createdAt, { timeZone: tz, calendar: st.calendar })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function Qr({ text, ...look }: { text: string; className?: string; style?: CSSProperties }) {
  const { path, squares } = qrPath(text);
  return (
    <svg viewBox={`0 0 ${squares} ${squares}`} shapeRendering="crispEdges" aria-hidden data-qr={text} {...look}>
      <path d={path} fill="#000" />
    </svg>
  );
}
