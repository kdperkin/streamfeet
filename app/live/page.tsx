import Link from "next/link";
import { artBg, Avatar } from "@/components/Art";
import AiPromoBanner from "@/components/AiPromoBanner";
import { getFeed } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function LiveNow() {
  const live = (await getFeed()).filter((i) => i.kind === "live");
  return (
    <div className="page">
      <h1>Live now</h1>
      {live.length === 0 && <p className="muted">Nobody is live. Check back soon.</p>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {live.map((i) => i.kind === "live" && (
          <Link key={i.stream.id} href={`/live/${i.stream.id}`} className="tile" style={{ background: artBg(i.stream.hue), borderRadius: 14 }}>
            <span>💅</span>
            <span className="exp" style={{ background: "var(--live)" }}>● LIVE{i.stream.viewers !== undefined ? ` · 👁 ${i.stream.viewers}` : ""}</span>
            <div className="lock" style={{ alignItems: "center" }}>
              <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <Avatar name={i.model.displayName} hue={i.model.avatarHue} url={i.model.avatarUrl} size={24} />@{i.model.handle}</span>
            </div>
          </Link>
        ))}
      </div>
      <div style={{ height: 14 }} />
      <AiPromoBanner />
    </div>
  );
}
