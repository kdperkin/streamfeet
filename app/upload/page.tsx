"use client";
import { useState } from "react";

/** Make a blurred teaser in the browser so the full photo never leaves the private bucket unpaid. */
async function blurPreview(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const w = 480, h = Math.round((img.height / img.width) * w);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.filter = "blur(18px)"; ctx.drawImage(img, 0, 0, w, h);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.7));
}

export default function Upload() {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [price, setPrice] = useState("8");
  const [msg, setMsg] = useState("");
  const submit = async () => {
    if (!file) return setMsg("Pick a photo");
    const fd = new FormData();
    fd.set("file", file); fd.set("preview", await blurPreview(file), "preview.jpg");
    fd.set("caption", caption); fd.set("price", price);
    const j = await fetch("/api/photos", { method: "POST", body: fd }).then((r) => r.json());
    setMsg(j.error ?? (j.demo ? "Demo mode: upload skipped." : j.status === "approved" ? "Posted!" : "Uploaded. It goes live after a quick review."));
  };
  return (
    <div className="page">
      <h1>Sell a photo</h1>
      <div className="card">
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <div style={{ height: 8 }} />
        <input placeholder="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} />
        <div style={{ height: 8 }} />
        <label className="muted">Price (USD)</label>
        <input type="number" min={1} max={500} value={price} onChange={(e) => setPrice(e.target.value)} />
        <p className="muted">Buyers see a blurred preview until they pay. You keep 80%.</p>
        <button className="cta full" onClick={submit}>Upload</button>
        {msg && <p className="muted">{msg}</p>}
      </div>
    </div>
  );
}
