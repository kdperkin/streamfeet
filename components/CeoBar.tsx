"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CEO_BAR_COOKIE, type CeoView } from "@/lib/ceo-views";
import CeoViewButton from "./CeoViewButton";

/** Shown while the CEO is looking around as a fan or creator: swap views or go back to the dashboard. */
export default function CeoBar() {
  const path = usePathname();
  const [view, setView] = useState<CeoView | null>(null);
  useEffect(() => {
    const v = document.cookie.split("; ").find((c) => c.startsWith(`${CEO_BAR_COOKIE}=`))?.split("=")[1];
    setView(v === "fan" || v === "creator" ? v : null);
  }, [path]);
  if (!view || path.startsWith("/ceo")) return null;
  return (
    <div className="ceo-bar">
      <a href="/ceo">← CEO</a>
      <span>Viewing as {view}</span>
      <CeoViewButton key={view} view={view === "fan" ? "creator" : "fan"} label={view === "fan" ? "Creator view" : "Fan view"} />
    </div>
  );
}
