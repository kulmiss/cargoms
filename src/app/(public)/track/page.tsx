import { isOn } from "@/lib/features";
import { PackageSearch, QrCode, Receipt } from "lucide-react";
import { TrackSearch, TrackingOff } from "./search-bar";

export const metadata = { title: "Track your item" };

export default async function TrackPage() {
  if (!(await isOn("tracking"))) return <TrackingOff />;
  return (
    <div>
      <TrackSearch autoFocus />
      <div className="card mt-3 px-6 py-10 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand dark:bg-brand/15">
          <PackageSearch className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold">Track your item</h1>
        <p className="mt-1 text-slate-500">Type your code in the box above to see where your item is.</p>
        <div className="mx-auto mt-6 grid max-w-md gap-3 text-left text-sm sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <Receipt className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
            <span>The code is on your receipt and in our SMS.</span>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
            <span>Or scan the QR code on your receipt or box.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
