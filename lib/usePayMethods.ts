"use client";
import { useEffect, useState } from "react";

export type PayMethods = { demo: boolean; card: boolean; paypal: boolean };
let once: Promise<PayMethods> | null = null;

/** Which processors are switched on (fetched once per page load and shared by every component). */
export function usePayMethods() {
  const [m, setM] = useState<PayMethods>({ demo: false, card: false, paypal: false });
  useEffect(() => {
    once ??= fetch("/api/payments").then((r) => r.json()).catch(() => ({ demo: false, card: false, paypal: false }));
    once.then(setM);
  }, []);
  return m;
}
