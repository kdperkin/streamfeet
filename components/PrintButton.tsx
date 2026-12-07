"use client";
export default function PrintButton() {
  return <button className="cta ghost" onClick={() => window.print()}>🖨 Print / save as PDF</button>;
}
