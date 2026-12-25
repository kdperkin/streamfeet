"use client";
import { useEffect, useState } from "react";

export type PayMethods = { demo: boolean; card: boolean; paypal: boolean; crypto: boolean; paypalConnect: boolean };
const NONE: PayMethods = { demo: false, card: false, paypal: false, crypto: false, paypalConnect: false };
let once: Promise<PayMethods> | null = null;

/** Which processors are switched on (fetched once per page load and shared by every component). */
export function usePayMethods() {
  const [m, setM] = useState<PayMethods>(NONE);
  useEffect(() => {
    once ??= fetch("/api/payments").then((r) => r.json()).catch(() => NONE);
    once.then(setM);
  }, []);
  return m;
}
