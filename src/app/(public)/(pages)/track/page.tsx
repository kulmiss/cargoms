import { QrCode, Receipt } from "lucide-react";
import { isOn } from "@/lib/features";
import { TrackSearch, TrackingOff } from "./search-bar";

export const metadata = { title: "Track your item" };

export default async function TrackPage() {
  if (!(await isOn("tracking"))) return <TrackingOff />;
  return (
    <>
      <TrackSearch autoFocus />
      <section className="band pull">
        <div className="scr">
          <div>
            <h2>Where is my code?</h2>
            <ul className="hints">
              <li>
                <Receipt className="ic" aria-hidden />
                It is on your receipt and in our message.
              </li>
              <li>
                <QrCode className="ic" aria-hidden />
                Or scan the QR code on your receipt or box with your phone camera.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
