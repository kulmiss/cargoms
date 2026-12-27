import { exampleItem, publicData } from "../../data";
import { Go, Head, HowSteps, Sticker } from "../../parts";

export const metadata = { title: "How it works" };

export default async function HowItWorks() {
  const { branches, list, name } = await publicData();
  return (
    <>
      <Head
        title="How it works"
        text="You bring the box to a branch. We fly it. It is picked up at a branch in the other city."
      />
      <section className="band black">
        <div className="split">
          <div>
            <h2>5 easy steps</h2>
            <p className="lead">
              Every box gets a sticker like this one. We scan the QR code (the square pattern) on the way.
            </p>
            <Sticker name={name} ex={exampleItem(branches)} />
          </div>
          <HowSteps />
        </div>
      </section>
      <section className="band">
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
