"use client";
import { useState } from "react";
import { BIG_GIFT_CENTS, GIFTS, money, type Gift } from "@/lib/types";
import GiftIcon from "./GiftIcon";

/**
 * Gift tray, laid out like TikTok: it covers only the bottom of the live, and Send sits under the gift you picked.
 * Gifts of $100 and up ask for a second tap, because gifts can't be taken back.
 */
export default function GiftSheet({ onSend, onClose, balanceCents }:
  { onSend: (g: Gift) => void; onClose: () => void; balanceCents: number }) {
  const [sel, setSel] = useState<Gift>(GIFTS[0]);
  const [sure, setSure] = useState(false);
  const pick = (g: Gift) => { setSel(g); setSure(false); };
  const short = balanceCents < sel.priceCents;
  const go = () => {
    if (short) { location.href = "/wallet"; return; }
    if (sel.priceCents >= BIG_GIFT_CENTS && !sure) return setSure(true);
    onSend(sel);
  };
  return (
    <>
      <div className="sheet-bg clear" onClick={onClose} />
      <div className="sheet gift-tray" role="dialog" aria-label="Send a gift" onClick={(e) => e.stopPropagation()}>
        <div className="row gift-head">
          <b>Gifts</b>
          <a href="/wallet" className="recharge"><span>{money(balanceCents)}</span> Recharge ›</a>
        </div>
        <div className="gift-grid">
          {GIFTS.map((g) => {
            const on = sel.id === g.id;
            return (
              <div key={g.id} className={`gift${on ? " sel" : ""}`}>
                <button className="pick" aria-pressed={on} aria-label={`${g.name}, ${money(g.priceCents)}`} onClick={() => pick(g)}>
                  <span className="e"><GiftIcon gift={g} size={48} float={on} /></span>
                  {!on && <span>{g.name}</span>}
                  <span className="p">{money(g.priceCents)}</span>
                </button>
                {on && <button className="gift-send" onClick={go}>{short ? "Recharge" : sure ? `Send ${money(sel.priceCents)}?` : "Send"}</button>}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
