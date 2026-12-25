"use client";
import { useEffect, useRef, useState } from "react";

/** The pop-up about screenshots, for creators before they go live and for fans when they join. */
export function ScreenshotNotice({ creator, onClose }: { creator?: boolean; onClose: () => void }) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => ok.current?.focus(), []);
  return (
    <div className="sheet-bg notice" onClick={(e) => e.stopPropagation()}>
      <div className="card" role="alertdialog" aria-modal="true" aria-labelledby="shot-title" aria-describedby="shot-text">
        <div style={{ fontSize: 40 }} aria-hidden="true">📵</div>
        <h2 id="shot-title">{creator ? "Screenshots are off for your fans" : "Screenshots are disabled"}</h2>
        {creator
          ? <div id="shot-text"><p>Fans are told not to screenshot or record. Each fan&apos;s username is on the video they see, and the video hides when they switch away.</p>
              <p className="muted">No website can fully block a phone&apos;s screenshot button or a second camera, so only show what you&apos;re comfortable with. Report anyone who shares your live.</p></div>
          : <div id="shot-text"><p>Screenshots and screen recording aren&apos;t allowed during lives. Your username is on the video you see.</p>
              <p className="muted">Sharing a creator&apos;s live can get your account banned.</p></div>}
        <button ref={ok} className="cta full" onClick={onClose}>{creator ? "Got it" : "I understand"}</button>
      </div>
    </div>
  );
}

/**
 * Sits over a fan's video: their username drifts across it, and the video is covered when they leave the page or press
 * a screenshot shortcut. This discourages copying. Browsers give websites no way to block a phone's own screenshot.
 */
export default function ScreenGuard({ handle }: { handle: string }) {
  const [away, setAway] = useState(false);
  const [caught, setCaught] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const hide = () => setAway(true);
    const back = () => setAway(document.hidden);
    const keys = (e: KeyboardEvent) => {
      // PrintScreen, Cmd+Shift+3/4/5 on a Mac, Win+Shift+S, and Ctrl/Cmd+P or S
      const shot = e.key === "PrintScreen" || (e.metaKey && e.shiftKey) || ((e.metaKey || e.ctrlKey) && ["p", "s"].includes(e.key.toLowerCase()));
      if (!shot) return;
      e.preventDefault();
      setCaught(true); clearTimeout(t); t = setTimeout(() => setCaught(false), 4000);
    };
    const vis = () => (document.hidden ? hide() : back());
    window.addEventListener("blur", hide); window.addEventListener("focus", back); document.addEventListener("visibilitychange", vis);
    window.addEventListener("keydown", keys); window.addEventListener("keyup", keys);
    return () => {
      clearTimeout(t); window.removeEventListener("blur", hide); window.removeEventListener("focus", back); document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("keydown", keys); window.removeEventListener("keyup", keys);
    };
  }, []);
  return (
    <>
      {handle && <div className="watermark" aria-hidden="true"><span>@{handle}</span><span>@{handle}</span></div>}
      {(away || caught) && <div className="guard" role="status"><span style={{ fontSize: 40 }} aria-hidden="true">📵</span>
        <b>{caught ? "Screenshots aren't allowed" : "Video hidden"}</b><small>{caught ? "The video comes back in a moment." : "Tap to keep watching."}</small></div>}
    </>
  );
}
