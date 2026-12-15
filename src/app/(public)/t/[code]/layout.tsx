import { ForceLight } from "../../track/force-light";

// Tracking pages are always light, whatever the phone or app theme is.
export default function TrackLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ForceLight />
      {children}
    </>
  );
}
