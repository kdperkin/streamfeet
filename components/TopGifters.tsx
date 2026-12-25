"use client";
import { useCallback, useEffect, useState } from "react";
import { GIFTS, money } from "@/lib/types";
import { Avatar } from "./Art";

export type Gifter = { id: string; handle: string; avatarUrl: string | null; cents: number };

/** Who gave the most in this live. Loaded once from the server, then kept up to date from the gifts people see. */
export function useTopGifters(streamId: string) {
  const [list, setList] = useState<Gifter[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({}); // how many of each gift, for the gift goal
  const load = useCallback(() => {
    if (!streamId) return;
    fetch(`/api/streams/${streamId}/gifters`).then((r) => r.json()).then((j) => { if (Array.isArray(j.top)) { setList(j.top); setCounts(j.counts); } }).catch(() => {});
  }, [streamId]);
  useEffect(load, [load]);
  const add = useCallback((id: string, handle: string, giftId: string, avatarUrl: string | null = null) => {
    const cents = GIFTS.find((g) => g.id === giftId)?.priceCents ?? 0;
    setCounts((c) => ({ ...c, [giftId]: (c[giftId] ?? 0) + 1 }));
    setList((l) => {
      const old = l.find((x) => x.id === id);
      return [...l.filter((x) => x.id !== id), { id, handle, avatarUrl: avatarUrl ?? old?.avatarUrl ?? null, cents: (old?.cents ?? 0) + cents }]
        .sort((a, b) => b.cents - a.cents);
    });
  }, []);
  return { list, counts, load, add };
}

/** The three small faces at the top of the live. Tap to see the full ranking. */
export function TopGifters({ list, onOpen }: { list: Gifter[]; onOpen: () => void }) {
  if (!list.length) return null;
  return (
    <button className="top-gifters" onClick={onOpen} aria-label="Top gifters">
      {list.slice(0, 3).map((g, i) => <span key={g.id} className={`r${i + 1}`}><Avatar name={g.handle} hue={(i * 90 + 280) % 360} url={g.avatarUrl} size={26} /></span>)}
    </button>
  );
}

export function GiftersSheet({ list, onClose }: { list: Gifter[]; onClose: () => void }) {
  return (
    <>
      <div className="sheet-bg clear" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label="Top gifters" onClick={(e) => e.stopPropagation()}>
        <h3>Top gifters</h3>
        {list.length === 0 && <p className="muted" style={{ textAlign: "center" }}>No gifts yet in this live.</p>}
        {list.map((g, i) => (
          <div key={g.id} className="gifter"><b className="n">{i + 1}</b><Avatar name={g.handle} hue={(i * 90 + 280) % 360} url={g.avatarUrl} size={40} />
            <span className="t">@{g.handle}</span><b>{money(g.cents)}</b></div>
        ))}
      </div>
    </>
  );
}
