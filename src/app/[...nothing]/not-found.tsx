import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import StaffNotFound from "../not-found";
import { publicData } from "../(public)/data";
import { SiteFrame } from "../(public)/site-frame";

// A wrong address. Customers stay on the website, with its colors and menu. Staff who are logged in see the staff look.
export default async function NotFound() {
  if (await getCurrentUser().catch(() => null)) return <StaffNotFound />;
  const data = await publicData();
  return (
    <SiteFrame data={data}>
      <section className="band sun head">
        <h1>We cannot find this page</h1>
        <p className="lead">The address may be wrong, or the page was moved. Please check the link.</p>
        <div className="acts">
          <Link className="btn" href="/">
            Go to the home page
          </Link>
          {data.track && (
            <Link className="btn line" href="/track">
              Track a box
            </Link>
          )}
        </div>
      </section>
    </SiteFrame>
  );
}
