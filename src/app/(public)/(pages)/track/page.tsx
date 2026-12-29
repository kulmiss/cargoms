import { isOn } from "@/lib/features";
import { exampleItem, publicData } from "../../data";
import { Qr } from "../../parts";
import { TrackSearch, TrackingOff } from "./search-bar";

export const metadata = { title: "Track your item" };

export default async function TrackPage() {
  if (!(await isOn("tracking"))) return <TrackingOff />;
  const { code } = exampleItem((await publicData()).branches);
  return (
    <>
      <TrackSearch autoFocus />
      <section className="band pull">
        <ul className="ways">
          <li className="scr">
            <div>
              <h2>Look at your receipt</h2>
              <p>The code is on it. It is also in our message.</p>
            </div>
            <div className="pic" aria-hidden>
              <div className="paper">
                Receipt
                <i />
                <i />
                <mark>{code}</mark>
                <i />
                <i />
              </div>
            </div>
          </li>
          <li className="scr">
            <div>
              <h2>Or scan the QR code</h2>
              <p>Open your phone camera. Point it at the square pattern on your receipt or box.</p>
            </div>
            <div className="pic">
              <Qr code={code} />
            </div>
          </li>
        </ul>
      </section>
    </>
  );
}
