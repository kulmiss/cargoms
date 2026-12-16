// Tracking and branch pages use a narrow column. It reads well on a phone.
export default function NarrowLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-6">{children}</div>;
}
