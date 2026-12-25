"use client";
import { useState } from "react";

/** Creator studio: set a saved live to Free or Locked with a price. */
export default function LiveAccess({ id, access, priceCents }: { id: string; access: "free" | "paid"; priceCents?: number | null }) {
  const [a, setA] = useState(access);
  const [price, setPrice] = useState(String((priceCents ?? 500) / 100));
  const [msg, setMsg] = useState("");
  const save = async (next: "free" | "paid") => {
    setMsg("");
    const cents = Math.round(Number(price) * 100);
    if (next === "paid" && !(cents >= 100 && cents <= 10000)) return setMsg("Price $1 to $100");
    const j = await fetch(`/api/streams/${id}`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ access: next, priceCents: cents }) }).then((r) => r.json()).catch(() => ({ error: "Couldn't save" }));
    if (j.error) return setMsg(j.error);
    setA(next); setMsg(j.demo ? "Demo mode: not saved." : "Saved");
  };
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
      <button className={`cta ${a === "free" ? "" : "ghost"}`} style={{ marginTop: 0, padding: "6px 12px" }} onClick={() => save("free")}>Free</button>
      <button className={`cta ${a === "paid" ? "" : "ghost"}`} style={{ marginTop: 0, padding: "6px 12px" }} onClick={() => save("paid")}>🔒 Locked</button>
      <span className="muted">$</span>
      <input type="number" min={1} max={100} value={price} onChange={(e) => setPrice(e.target.value)} style={{ width: 70 }} aria-label="Price in dollars" />
      {msg && <span className="muted" style={{ fontSize: 12 }}>{msg}</span>}
    </div>
  );
}
