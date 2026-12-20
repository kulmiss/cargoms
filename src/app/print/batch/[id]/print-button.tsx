"use client";
export function PrintButton() {
  return (
    <div className="no-print mb-4 text-right print:hidden">
      <button
        onClick={() => window.print()}
        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
      >
        Print
      </button>
    </div>
  );
}
