"use client";
import { useCallback, useRef, useState } from "react";
import { BIG_GIFT_CENTS, GIFTS, type Gift } from "@/lib/types";
import { Avatar } from "./Art";
import GiftIcon from "./GiftIcon";

type Banner = { key: string; from: string; avatar?: string | null; gift: Gift; count: number };
const BANNER_MS = 5000;

/** Floating hearts, gift banners and notices, shared by the viewer and creator screens. */
export function useLiveFx() {
  const [hearts, setHearts] = useState<{ id: number; dx: number; c: string }[]>([]);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [big, setBig] = useState<{ id: number; gift: Gift } | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const heart = useCallback(() => {
    const id = Math.random();
    const colors = ["#ff2eae", "#ff7ac8", "#ffd166", "#c084fc", "#34d399"];
    setHearts((h) => [...h.slice(-30), { id, dx: Math.round(Math.random() * 80 - 40), c: colors[Math.floor(Math.random() * colors.length)] }]);
    setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 1600);
  }, []);
  const toast = useCallback((text: string) => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-1), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  /**
   * Shows a sent gift: a banner with who sent it. The same person sending the same gift again within 5 seconds
   * is a combo, so the banner counts up (x2, x3...) instead of stacking. Expensive gifts also play big in the center.
   */
  const gift = useCallback((from: string, giftId: string, avatar?: string | null) => {
    const g = GIFTS.find((x) => x.id === giftId);
    if (!g) return;
    const key = `${from}|${giftId}`;
    setBanners((b) => (b.some((x) => x.key === key)
      ? b.map((x) => (x.key === key ? { ...x, count: x.count + 1 } : x))
      : [...b.slice(-2), { key, from, avatar, gift: g, count: 1 }]));
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => setBanners((b) => b.filter((x) => x.key !== key)), BANNER_MS);
    if (g.priceCents < BIG_GIFT_CENTS) return;
    const id = Math.random();
    setBig({ id, gift: g });
    setTimeout(() => setBig((b) => (b?.id === id ? null : b)), 3500);
  }, []);
  const layer = (
    <>
      {hearts.map((h) => (
        <span key={h.id} className="floater" style={{ color: h.c, ["--dx" as string]: `${h.dx}px` }}>♥</span>
      ))}
      <div className="toasts" role="status">{toasts.map((t) => <div key={t.id} className="toast">{t.text}</div>)}</div>
      <div className="gift-banners">
        {banners.map((b) => (
          <div key={b.key} className="gift-banner">
            <Avatar name={b.from} hue={310} url={b.avatar} size={34} />
            <span className="t"><b>{b.from}</b><small>sent {b.gift.name}</small></span>
            <GiftIcon gift={b.gift} size={44} />
            <i key={b.count}>x{b.count}</i>
          </div>
        ))}
      </div>
      {big && <div key={big.id} className="gift-big"><GiftIcon gift={big.gift} size={190} /></div>}
    </>
  );
  return { heart, toast, gift, layer };
}
