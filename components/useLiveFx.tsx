"use client";
import { useCallback, useState } from "react";
import { BIG_GIFT_CENTS, GIFTS, type Gift } from "@/lib/types";
import GiftIcon from "./GiftIcon";

/** Floating hearts + gift toasts shared by viewer and model screens. */
export function useLiveFx() {
  const [hearts, setHearts] = useState<{ id: number; dx: number; c: string }[]>([]);
  const [toasts, setToasts] = useState<{ id: number; text: string; gift?: Gift }[]>([]);
  const [big, setBig] = useState<{ id: number; from: string; gift: Gift } | null>(null);
  const heart = useCallback(() => {
    const id = Math.random();
    const colors = ["#ff2eae", "#ff7ac8", "#ffd166", "#c084fc", "#34d399"];
    setHearts((h) => [...h.slice(-30), { id, dx: Math.round(Math.random() * 80 - 40), c: colors[Math.floor(Math.random() * colors.length)] }]);
    setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 1600);
  }, []);
  const toast = useCallback((text: string, gift?: Gift) => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, gift }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  /** Shows a sent gift to everyone: a toast with its icon, plus a big center moment for the expensive ones. */
  const gift = useCallback((from: string, giftId: string) => {
    const g = GIFTS.find((x) => x.id === giftId);
    if (!g) return;
    toast(`${from} sent ${g.name}`, g);
    if (g.priceCents < BIG_GIFT_CENTS) return;
    const id = Math.random();
    setBig({ id, from, gift: g });
    setTimeout(() => setBig((b) => (b?.id === id ? null : b)), 3500);
  }, [toast]);
  const layer = (
    <>
      {hearts.map((h) => (
        <span key={h.id} className="floater" style={{ color: h.c, ["--dx" as string]: `${h.dx}px` }}>♥</span>
      ))}
      <div className="toasts">{toasts.map((t) => <div key={t.id} className={`toast${t.gift ? " with-gift" : ""}`}>{t.gift && <GiftIcon gift={t.gift} size={30} />}{t.text}</div>)}</div>
      {big && <div key={big.id} className="gift-big"><GiftIcon gift={big.gift} size={190} /><b>{big.from} sent {big.gift.name}</b></div>}
    </>
  );
  return { heart, toast, gift, layer };
}
