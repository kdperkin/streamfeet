"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { SearchHit } from "@/lib/data";
import StorageMeter, { planFull } from "@/components/StorageMeter";
import { isDemo } from "@/lib/config";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { CreatorPlan } from "@/lib/types";

const MAX_PHOTO = 15_000_000, MAX_VIDEO = 50_000_000; // Supabase free plan: 50 MB per file

/** Draw a photo, or a frame from a video, into a 480px JPEG. Paid posts get blurred so the real file stays locked. */
async function makePreview(file: File, blur: boolean): Promise<Blob> {
  let src: CanvasImageSource, w0: number, h0: number;
  if (file.type.startsWith("video/")) {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(file);
    await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error("Can't read this video")); });
    v.currentTime = Math.min(1, (v.duration || 2) / 2);
    await new Promise<void>((res) => { v.onseeked = () => res(); });
    src = v; w0 = v.videoWidth; h0 = v.videoHeight;
  } else {
    const img = await createImageBitmap(file);
    src = img; w0 = img.width; h0 = img.height;
  }
  const w = 480, h = Math.round((h0 / w0) * w);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  if (blur) ctx.filter = "blur(18px)";
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.75));
}

export default function Upload() {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [free, setFree] = useState(false);
  const [price, setPrice] = useState("8");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<CreatorPlan | null>(null);
  const [upsell, setUpsell] = useState(false);
  const loadPlan = () => fetch("/api/creator-pro").then((r) => r.json()).then((j) => { if (!j.error) setPlan(j); }).catch(() => {});
  useEffect(() => { loadPlan(); }, []);
  const full = !!plan && planFull(plan);
  // Typing @na at the end of the caption suggests verified creators to tag
  const [people, setPeople] = useState<string[]>([]);
  const at = /(?:^|\s)@([a-z0-9_]{1,24})$/i.exec(caption)?.[1];
  useEffect(() => {
    if (!at) return setPeople([]);
    const t = setTimeout(() => fetch(`/api/search?q=${encodeURIComponent(at)}`).then((r) => r.json())
      .then((j: SearchHit[]) => setPeople(Array.isArray(j) ? j.filter((h) => h.model.verified && h.model.handle !== at.toLowerCase()).slice(0, 5).map((h) => h.model.handle) : [])).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [at]);
  const isVideo = !!file?.type.startsWith("video/");

  const submit = async () => {
    setMsg("");
    if (!file) return setMsg("Pick a photo or video");
    if (!file.type.startsWith("image/") && !isVideo) return setMsg("Photos or videos only");
    if (file.size > (isVideo ? MAX_VIDEO : MAX_PHOTO)) return setMsg(isVideo ? "Videos up to 50 MB" : "Photos up to 15 MB");
    const priceCents = free ? 0 : Math.round(Number(price) * 100);
    if (!free && !(priceCents >= 100 && priceCents <= 50000)) return setMsg("Price $1 to $500, or make it free");
    if (plan && plan.bytes + file.size > plan.maxBytes) { setUpsell(true); return setMsg("This file doesn't fit in the storage you have left."); }
    setUpsell(false);
    if (isDemo) return setMsg("Demo mode: upload skipped.");
    setBusy(true);
    try {
      const sb = supabaseBrowser();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return setMsg("Log in first");
      const id = crypto.randomUUID();
      const ext = (file.name.split(".").pop() || (isVideo ? "mp4" : "jpg")).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
      const preview = await makePreview(file, !free);
      // Straight to storage with the creator's own login (database rules only allow their own folder).
      const up1 = await sb.storage.from("photos").upload(`${user.id}/${id}.${ext}`, file, { contentType: file.type });
      if (up1.error) return setMsg(`Upload failed: ${up1.error.message}`);
      const up2 = await sb.storage.from("previews").upload(`${user.id}/${id}.jpg`, preview, { contentType: "image/jpeg" });
      if (up2.error) {
        await sb.storage.from("photos").remove([`${user.id}/${id}.${ext}`]); // don't leave a half upload using storage
        return setMsg(`Preview failed: ${up2.error.message}`);
      }
      const j = await fetch("/api/photos", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, ext, mediaType: isVideo ? "video" : "photo", caption, priceCents }) }).then((r) => r.json());
      if (j.planFull) { setUpsell(true); loadPlan(); }
      if (j.error) return setMsg(j.error);
      setMsg("Uploaded. It goes live on your profile after a quick review.");
      setFile(null); setCaption(""); loadPlan();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Upload failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <h1>Post a photo or video</h1>
      {plan && (
        <div className="card">
          <div className="row"><h2 style={{ margin: 0 }}>{plan.pro ? "Creator Pro" : "Free plan"}</h2>
            <Link href="/creator-pro" className="muted">{plan.pro ? "Manage" : "Get more space"}</Link></div>
          <StorageMeter plan={plan} />
          {(full || upsell) && !plan.pro && <Link href="/creator-pro" className="cta full">Upgrade to Creator Pro</Link>}
          {(full || upsell) && <p className="muted" style={{ marginBottom: 0 }}>{full ? "Your plan is full. " : ""}{plan.pro ? "Delete" : "Or delete"} old posts in <Link href="/settings/posts" style={{ textDecoration: "underline" }}>Settings</Link> to free up space.</p>}
        </div>
      )}
      <div className="card">
        <input type="file" accept="image/*,video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {file && <p className="muted">{isVideo ? "🎬 Video" : "📸 Photo"} · {(file.size / 1e6).toFixed(1)} MB</p>}
        <div style={{ height: 8 }} />
        <input placeholder="Caption, #hashtags, @creators" maxLength={200} value={caption} onChange={(e) => setCaption(e.target.value)} />
        {people.length > 0 && <div className="chips" style={{ marginTop: 8 }}>{people.map((h) => <button key={h} onClick={() => setCaption(caption.replace(/@[a-z0-9_]*$/i, `@${h} `))}>@{h}</button>)}</div>}
        <p className="muted" style={{ margin: "8px 0 0" }}>Add hashtags like #pedicure so people find your post in Explore. Type @ to tag another creator.</p>
        <div className="tabs" style={{ margin: "12px 0 8px" }}>
          <button className={free ? "on" : ""} onClick={() => setFree(true)}>Free</button>
          <button className={!free ? "on" : ""} onClick={() => setFree(false)}>Locked (paid)</button>
        </div>
        {!free && (
          <>
            <label className="muted">Price (USD)</label>
            <input type="number" min={1} max={500} value={price} onChange={(e) => setPrice(e.target.value)} />
          </>
        )}
        <p className="muted">{free ? "Everyone on Streamfeet can see it." : "Fans see a blurred preview until they unlock it. You keep 80%."}</p>
        <button className="cta full" onClick={submit} disabled={busy || full}>{busy ? "Uploading…" : "Upload"}</button>
        {msg && <p className="muted">{msg}</p>}
      </div>
    </div>
  );
}
