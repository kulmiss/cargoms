import { exampleItem, publicData } from "../../data";
import { stepPictures } from "../../drawings";
import { Go, Head, HOW } from "../../parts";

export const metadata = { title: "How it works" };

export default async function HowItWorks() {
  const { branches, list } = await publicData();
  const pictures = stepPictures(exampleItem(branches).code);
  return (
    <>
      <Head
        title="How it works"
        text="You bring the box to a branch. We fly it. It is picked up at a branch in the other city."
      />
      <section className="band">
        <ol className="steps pics">
          {HOW.map((x, i) => (
            <li key={x.title}>
              {pictures[i]}
              <div>
                <h2>
                  {i + 1}. {x.title}
                </h2>
                <p>{x.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="band grey">
        <div className="split">
          <h2>We work from branch to branch</h2>
          <div>
            <p className="lead">
              We do not bring boxes to your home. You bring the box to a branch, and the other person comes to a branch
              with the code and an ID card.
            </p>
            <div className="acts">
              {list && <Go href="/branches">Find a branch</Go>}
              <Go href="/cannot-send" line>
                What you can&apos;t send
              </Go>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
