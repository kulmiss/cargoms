import { notFound } from "next/navigation";

// Every address that does not exist comes here. The words are in not-found.tsx next to this file.
export const dynamic = "force-dynamic";
export const metadata = { title: "Page not found" };

export default function Nothing() {
  notFound();
}
