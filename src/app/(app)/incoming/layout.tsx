import type { ReactNode } from "react";

// The name in the browser tab. The page itself runs in the browser, so it cannot set it.
export const metadata = { title: "Coming to my branch" };

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
