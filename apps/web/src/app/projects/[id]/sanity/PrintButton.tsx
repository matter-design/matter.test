"use client";
export function PrintButton() {
  return (
    <button type="button" className="btn btn-dark btn-sm no-print" onClick={() => window.print()}>
      Print / Save as PDF
    </button>
  );
}
