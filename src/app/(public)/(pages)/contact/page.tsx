import { publicData } from "../../data";
import { Go, Head, Questions } from "../../parts";

export const metadata = { title: "Help and contact" };

export default async function Contact() {
  const data = await publicData();
  // One branch of each city, so the list stays short. All the others are on the page with all branches.
  const phones = data.branches
    .filter((b, i, all) => b.phone && all.findIndex((x) => x.phone && x.city.code === b.city.code) === i)
    .slice(0, 5);
  return (
    <>
      <Head title="Help and contact" text="Short answers to common questions." />
      <section className="band">
        <div className="split top">
          <div>
            <h2>Still need help?</h2>
            <p className="lead">Call your nearest branch. Have your code ready.</p>
            {data.list && (
              <>
                {phones.length > 0 && (
                  <ul className="phones">
                    {phones.map((b) => (
                      <li key={b.id}>
                        <a href={`tel:${b.phone.replace(/\s/g, "")}`}>
                          <span>
                            <b>{b.name}</b>
                            {b.city.name}, {b.city.country.name}
                          </span>
                          <b>{b.phone}</b>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="acts">
                  <Go href="/branches">See all branches</Go>
                </div>
              </>
            )}
          </div>
          <Questions data={data} />
        </div>
      </section>
    </>
  );
}
