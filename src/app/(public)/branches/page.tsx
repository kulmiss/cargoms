import { MapPin, Phone } from "lucide-react";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";

export const metadata = { title: "Our branches" };

export default async function PublicBranches() {
  if (!(await isOn("public_branches"))) return <p className="text-center text-slate-500">This page is not open now.</p>;
  const branches = await db.branch.findMany({ where: { active: true }, orderBy: [{ city: { name: "asc" } }, { name: "asc" }], select: { id: true, name: true, address: true, phone: true, city: { select: { name: true, country: { select: { name: true } } } } } });
  const groups = new Map<string, typeof branches>();
  for (const b of branches) {
    const k = `${b.city.name}, ${b.city.country.name}`;
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }
  return (
    <div>
      <h1 className="text-2xl font-semibold">Our branches</h1>
      <p className="mt-1 text-slate-500">Send and pick up at any branch. Prices are given at the counter.</p>
      <div className="mt-6 space-y-6">
        {[...groups.entries()].map(([city, list]) => (
          <section key={city}>
            <h2 className="mb-2 font-semibold">{city}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((b) => (
                <div key={b.id} className="card p-4">
                  <div className="font-medium">{b.name}</div>
                  {b.address && <div className="mt-1 flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{b.address}</div>}
                  {b.phone && <a href={`tel:${b.phone.replace(/\s/g, "")}`} className="mt-1 flex items-center gap-2 text-sm text-brand"><Phone className="h-4 w-4" />{b.phone}</a>}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
