import type { Metadata } from "next";
import Link from "next/link";
import { PackageSearch } from "lucide-react";

export const metadata: Metadata = { title: "Page not found" };

// A wrong address. "/" is right for everyone: staff see their home page, other people see the website.
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="card w-full max-w-md p-8 text-center">
        <PackageSearch className="mx-auto h-12 w-12 text-brand" />
        <h1 className="mt-3 text-xl font-semibold">We cannot find this page</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          The address may be wrong, or the page was moved. Please check the link.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-11 items-center justify-center rounded-lg bg-brand px-6 text-sm font-medium text-white hover:bg-brand-600"
        >
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
