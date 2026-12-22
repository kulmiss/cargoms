import { publicData } from "../../data";
import { Go, Head, Questions } from "../../parts";

export const metadata = { title: "Help and contact" };

export default async function Contact() {
  const data = await publicData();
  return (
    <>
      <Head title="Help and contact" text="Short answers to common questions." />
      <section className="band">
        <div className="split top">
          <div>
            <h2>Still need help?</h2>
            <p className="lead">Call your nearest branch. Have your code ready.</p>
            {data.list && (
              <div className="acts">
                <Go href="/branches">Find a phone number</Go>
              </div>
            )}
          </div>
          <Questions data={data} />
        </div>
      </section>
    </>
  );
}
