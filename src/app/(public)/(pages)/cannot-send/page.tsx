import { publicData } from "../../data";
import { CannotSend, Go, Head } from "../../parts";

export const metadata = { title: "What you can't send" };

// The list and the weight come from Settings > Rules.
export default async function CannotSendPage() {
  const { settings: s, list } = await publicData();
  return (
    <>
      <Head title="What you can't send" text="For safety, we do not take some things at our branches." />
      <section className="band">
        <div className="split top">
          {s.forbiddenItems.length > 0 ? (
            <CannotSend items={s.forbiddenItems} />
          ) : (
            <p className="lead">Please ask at the branch before you pack.</p>
          )}
          <div>
            {s.maxWeightKg > 0 && (
              <>
                <p className="kg first">{s.maxWeightKg} kg</p>
                <h2>This is the most one box can weigh</h2>
              </>
            )}
            <p className="lead">
              You can send many boxes with one code. Not sure about something? Ask at the branch before you pack.
            </p>
            {list && (
              <div className="acts">
                <Go href="/branches">Find a branch</Go>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
