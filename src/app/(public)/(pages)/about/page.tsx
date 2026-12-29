import { publicData } from "../../data";
import { Airport } from "../../airport";
import { Why } from "../../parts";

export const metadata = { title: "About us" };

export default async function About() {
  const data = await publicData();
  const { name, branches, cities, countries } = data;
  const names = countries.length > 1 ? `${countries.slice(0, -1).join(", ")} and ${countries.at(-1)}` : countries[0];
  return (
    <>
      <section className="hero">
        <div>
          <h1>We move boxes between cities</h1>
          <p className="lead">
            {name} sends boxes from branch to branch. Boxes between cities go by plane. Our staff take each box to the
            airport and collect it on the other side.
          </p>
        </div>
        <Airport data={data} />
      </section>
      {branches.length > 0 && (
        <section className="band">
          <ul className="facts">
            <li>
              <b>{cities.length}</b>
              {cities.length === 1 ? "city" : "cities"}
            </li>
            <li>
              <b>{branches.length}</b>
              {branches.length === 1 ? "branch" : "branches"}
            </li>
            <li>
              <b>{countries.length}</b>
              {countries.length === 1 ? "country" : "countries"}: {names}
            </li>
          </ul>
        </section>
      )}
      <section className="band grey">
        <div>
          <h2>How we take care of your box</h2>
          <Why data={data} />
        </div>
      </section>
    </>
  );
}
