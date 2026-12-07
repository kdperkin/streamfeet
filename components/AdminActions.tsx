"use client";
import { useState } from "react";

export default function AdminActions({ kind, id, actions }: { kind: string; id: string; actions: [string, string][] }) {
  const [done, setDone] = useState("");
  if (done) return <span className="status ok">{done}</span>;
  return (
    <div style={{ display: "flex", gap: 8 }}>
      {actions.map(([a, label]) => (
        <button key={a} className="cta ghost" style={{ marginTop: 0 }} onClick={async () => {
          await fetch("/api/admin/moderate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id, action: a }) });
          setDone(label);
        }}>{label}</button>
      ))}
    </div>
  );
}
