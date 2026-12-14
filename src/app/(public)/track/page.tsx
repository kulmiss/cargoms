import { redirect } from "next/navigation";
import { isOn } from "@/lib/features";
import { Search } from "lucide-react";

export const metadata = { title: "Track your item" };

async function go(form: FormData) {
  "use server";
  const code = String(form.get("code") ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (code) redirect(`/t/${encodeURIComponent(code)}`);
}

export default async function TrackPage() {
  if (!(await isOn("tracking"))) return <p className="text-center text-slate-500">Tracking is not open now.</p>;
  return (
    <div className="py-8 text-center">
      <h1 className="text-2xl font-semibold">Track your item</h1>
      <p className="mt-1 text-slate-500">Type the code on your receipt, like ADD-48213.</p>
      <form action={go} className="mx-auto mt-6 flex max-w-md gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input name="code" required autoFocus className="input h-12 pl-10 font-mono text-lg uppercase" placeholder="ADD-48213" autoComplete="off" />
        </div>
        <button className="h-12 rounded-lg bg-brand px-5 font-medium text-white hover:bg-brand-600">Track</button>
      </form>
    </div>
  );
}
