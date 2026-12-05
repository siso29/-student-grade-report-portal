"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center justify-center rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft print:hidden"
    >
      Print / Save as PDF
    </button>
  );
}
