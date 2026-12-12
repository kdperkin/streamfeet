"use client";
import { useState } from "react";

const REASONS: [string, string][] = [
  ["underage", "Person may be under 18"],
  ["non_consensual", "Shared without consent"],
  ["stolen_content", "Stolen / not their content"],
  ["harassment", "Harassment or abuse"],
  ["spam", "Spam or scam"],
  ["other", "Something else"],
];

export default function ReportSheet({ targetType, targetId, userId, onClose }:
  { targetType: "photo" | "stream" | "profile"; targetId: string; userId?: string; onClose: () => void }) {
  const [done, setDone] = useState("");
  const report = async (reason: string) => {
    await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType, targetId, reason }) });
    setDone("Thanks. Our team will review this. Serious reports hide the content right away.");
  };
  const block = async () => {
    await fetch("/api/block", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId, block: true }) });
    setDone("Blocked. You won't see each other's content or lives.");
  };
  return (
    <>
      <div className="sheet-bg" onClick={onClose} />
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        {done ? (
          <><h3>Done</h3><p className="muted" style={{ textAlign: "center" }}>{done}</p>
            <button className="cta full" onClick={onClose}>Close</button></>
        ) : (
          <>
            <h3>Report or block</h3>
            {REASONS.map(([k, label]) => (
              <button key={k} className="list-btn" onClick={() => report(k)}>{label}</button>
            ))}
            {userId && <button className="list-btn" style={{ color: "var(--live)" }} onClick={block}>Block this user</button>}
            <p className="muted" style={{ textAlign: "center" }}>
              Under-18 and non-consent reports hide content right away. <a href="/legal/report-illegal-content">More ways to report</a>
            </p>
          </>
        )}
      </div>
    </>
  );
}
