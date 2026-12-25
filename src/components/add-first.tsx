"use client";
import Link from "next/link";
import { useCanOpen } from "./can-open";
import { Alert } from "./ui";

/** Something is missing, and another page adds it: say what, with a link for the people who can open that page. */
export function AddFirst({
  text,
  link,
  href,
  className,
}: {
  text: string;
  link: string;
  href: string;
  className?: string;
}) {
  const canOpen = useCanOpen();
  return (
    <Alert kind="warn" className={className}>
      {text}{" "}
      {canOpen(href) ? (
        <Link href={href} className="font-semibold underline">
          {link}
        </Link>
      ) : (
        "Please ask your manager."
      )}
    </Alert>
  );
}
