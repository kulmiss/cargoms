"use client";
import { useMemo, useState } from "react";
import { Navigation, Phone, Search } from "lucide-react";
import type { PublicBranch } from "../../data";
import { LocationsMap } from "./locations-map";

type Props = {
  branches: (PublicBranch & { map: string })[];
  cities: { code: string; name: string }[];
  city: string;
};

// The branch list with a search box and one button for each city. It works at once, with no new page load.
export function BranchList({ branches, cities, city: first }: Props) {
  const [city, setCity] = useState(first);
  const [text, setText] = useState("");
  const shown = useMemo(() => {
    const t = text.trim().toLowerCase();
    return branches.filter(
      (b) =>
        (!city || b.city.code === city) &&
        (!t || [b.name, b.address, b.city.name, b.city.country.name].join(" ").toLowerCase().includes(t)),
    );
  }, [branches, city, text]);

  return (
    <>
      <section className="band sun head">
        <div>
          <h1>Find a branch</h1>
          <p className="lead">You can send and pick up at every branch. We give the price at the counter.</p>
          <label className="find">
            <Search className="ic" aria-hidden />
            <input
              aria-label="Find a branch"
              placeholder="City, branch or street"
              autoComplete="off"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setCity("");
              }}
            />
          </label>
        </div>
      </section>
      <section className="band near">
        {cities.length > 1 && (
          <div className="pills" role="group" aria-label="Cities">
            {[{ code: "", name: "All cities" }, ...cities].map((c) => (
              <button
                key={c.code}
                type="button"
                aria-pressed={city === c.code}
                onClick={() => {
                  setCity(c.code);
                  setText("");
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
        <div className="find2">
          <div aria-live="polite">
            {shown.map((b) => (
              <article key={b.id} className="br">
                <span className="sign" aria-hidden>
                  {b.city.code}
                </span>
                <div>
                  <h2>{b.name}</h2>
                  {b.address && <p>{b.address}</p>}
                  <p className="soft">
                    {b.city.name}, {b.city.country.name}
                  </p>
                </div>
                <div className="acts">
                  {b.phone && (
                    <a className="btn" href={`tel:${b.phone.replace(/\s/g, "")}`}>
                      <Phone className="ic" aria-hidden />
                      {b.phone}
                    </a>
                  )}
                  <a className="btn line" href={b.map} target="_blank" rel="noopener noreferrer">
                    <Navigation className="ic" aria-hidden />
                    Map
                  </a>
                </div>
              </article>
            ))}
            {!shown.length && (
              <p className="lead">
                {branches.length
                  ? "We have no branch with this name. Try another city."
                  : "Our branches will show here soon."}
              </p>
            )}
          </div>
          <div className="side">
            <LocationsMap branches={branches} />
          </div>
        </div>
      </section>
    </>
  );
}
