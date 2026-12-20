"use client";
import Link from "next/link";
import { Printer } from "lucide-react";

export function PrintBar({ id, doc, size, code }: { id: string; doc: string; size: string; code: string }) {
  const tab = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm ${active ? "bg-slate-900 text-white" : "bg-white text-slate-700 hover:bg-slate-100"}`;
  return (
    <div className="no-print mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-2 px-3 print:hidden">
      <span className="font-mono font-semibold">{code}</span>
      <div className="flex gap-1 rounded-lg bg-slate-300 p-1">
        <Link className={tab(doc === "receipt")} href={`/print/${id}?doc=receipt&size=${size}`}>
          Receipt
        </Link>
        <Link className={tab(doc === "stickers")} href={`/print/${id}?doc=stickers&size=${size}`}>
          Stickers
        </Link>
      </div>
      <div className="flex gap-1 rounded-lg bg-slate-300 p-1">
        <Link className={tab(size === "label")} href={`/print/${id}?doc=${doc}&size=label`}>
          Label printer
        </Link>
        <Link className={tab(size === "a4")} href={`/print/${id}?doc=${doc}&size=a4`}>
          A4 paper
        </Link>
      </div>
      <button
        onClick={() => window.print()}
        className="ml-auto inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
      >
        <Printer className="h-4 w-4" /> Print
      </button>
    </div>
  );
}
