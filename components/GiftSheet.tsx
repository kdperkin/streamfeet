"use client";
import { useState } from "react";
import { GIFTS, money, type Gift } from "@/lib/types";
import GiftIcon from "./GiftIcon";

export default function GiftSheet({ onSend, onClose, balanceCents }:
  { onSend: (g: Gift) => void; onClose: () => void; balanceCents: number }) {
  const [sel, setSel] = useState<Gift>(GIFTS[0]);
  const topup = () => { location.href = "/wallet"; };
  return (
    <>
      <div className="sheet-bg" onClick={onClose} />
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h3>Send a gift</h3>
        <div className="gift-grid">
          {GIFTS.map((g) => (
            <button key={g.id} className={`gift${sel.id === g.id ? " sel" : ""}`} onClick={() => setSel(g)}>
              <span className="e"><GiftIcon gift={g} size={44} float={sel.id === g.id} /></span>{g.name}<b>{money(g.priceCents)}</b>
            </button>
          ))}
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="muted" onClick={topup}>Balance {money(balanceCents)} · Top up ›</button>
          <button className="cta" style={{ marginTop: 0 }} disabled={balanceCents < sel.priceCents}
            onClick={() => onSend(sel)}>Send {sel.name}</button>
        </div>
      </div>
    </>
  );
}
