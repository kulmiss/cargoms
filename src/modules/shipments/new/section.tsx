"use client";
import type { ReactNode } from "react";

/** One card of the form, with a small picture and a title. */
export function Section({
  icon,
  title,
  children,
  right,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="text-brand">{icon}</span>
        {title}
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </section>
  );
}
