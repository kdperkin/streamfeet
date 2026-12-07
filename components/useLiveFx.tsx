"use client";
import { useCallback, useState } from "react";

/** Floating hearts + gift toasts shared by viewer and model screens. */
export function useLiveFx() {
  const [hearts, setHearts] = useState<{ id: number; dx: number; c: string }[]>([]);
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const heart = useCallback(() => {
    const id = Math.random();
    const colors = ["#ff2eae", "#ff7ac8", "#ffd166", "#c084fc", "#34d399"];
    setHearts((h) => [...h.slice(-30), { id, dx: Math.round(Math.random() * 80 - 40), c: colors[Math.floor(Math.random() * colors.length)] }]);
    setTimeout(() => setHearts((h) => h.filter((x) => x.id !== id)), 1600);
  }, []);
  const toast = useCallback((text: string) => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-3), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  const layer = (
    <>
      {hearts.map((h) => (
        <span key={h.id} className="floater" style={{ color: h.c, ["--dx" as string]: `${h.dx}px` }}>♥</span>
      ))}
      <div className="toasts">{toasts.map((t) => <div key={t.id} className="toast">{t.text}</div>)}</div>
    </>
  );
  return { heart, toast, layer };
}
