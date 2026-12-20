import { MapPin, Navigation, Phone, Store } from "lucide-react";
import { db } from "@/lib/db";
import { isOn } from "@/lib/features";
import { mapLink } from "../../map-link";

export const metadata = { title: "Our branches" };

export default async function PublicBranches() {
  if (!(await isOn("public_branches")))
    return (
      <div className="card mx-auto mt-6 max-w-md p-8 text-center">
        <h1 className="text-lg font-semibold">This page is not open now</h1>
        <p className="mt-1 text-sm text-slate-500">Please call your branch.</p>
      </div>
    );
  const branches = await db.branch.findMany({
    where: { active: true },
    orderBy: [{ city: { name: "asc" } }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      address: true,
      phone: true,
      lat: true,
      lng: true,
      city: { select: { name: true, code: true, country: { select: { name: true } } } },
    },
  });
  const groups = new Map<string, { id: string; list: typeof branches }>();
  for (const b of branches) {
    const k = `${b.city.name}, ${b.city.country.name}`;
    const g = groups.get(k) ?? { id: `city-${b.city.code.toLowerCase()}`, list: [] };
    g.list.push(b);
    groups.set(k, g);
  }
  return (
    <div>
      <div className="card px-6 py-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand dark:bg-slate-800">
          <Store className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold">Our branches</h1>
        <p className="mt-1 text-slate-500">Send and pick up at any branch. We give the price at the counter.</p>
        {groups.size > 1 && (
          <nav aria-label="Cities" className="mt-5 flex flex-wrap justify-center gap-2">
            {[...groups.entries()].map(([city, g]) => (
              <a
                key={g.id}
                href={`#${g.id}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium hover:bg-brand-50 hover:text-brand"
              >
                <MapPin className="h-3.5 w-3.5" />
                {city.split(",")[0]}
              </a>
            ))}
          </nav>
        )}
      </div>

      <div className="mt-6 space-y-8">
        {[...groups.entries()].map(([city, g]) => (
          <section key={g.id} id={g.id} className="scroll-mt-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-500">
              {city}
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">{g.list.length}</span>
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {g.list.map((b) => {
                const phone = b.phone?.replace(/\s/g, "");
                return (
                  <div key={b.id} className="card flex flex-col p-5">
                    <div className="text-lg font-semibold">{b.name}</div>
                    {b.address && (
                      <div className="mt-1 flex items-start gap-2 text-sm text-slate-600">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        {b.address}
                      </div>
                    )}
                    {b.phone && (
                      <div className="mt-1 flex items-center gap-2 text-sm text-slate-600">
                        <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                        {b.phone}
                      </div>
                    )}
                    <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                      {phone && (
                        <a
                          href={`tel:${phone}`}
                          className="flex h-11 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-white hover:bg-brand-600"
                        >
                          <Phone className="h-4 w-4" />
                          Call
                        </a>
                      )}
                      <a
                        href={mapLink({ lat: b.lat, lng: b.lng, address: b.address, name: b.name, city: b.city.name })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 font-semibold hover:bg-slate-50 ${phone ? "" : "col-span-2"}`}
                      >
                        <Navigation className="h-4 w-4" />
                        Open map
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
