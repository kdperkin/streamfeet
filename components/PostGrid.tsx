import Link from "next/link";
import type { FeedItem } from "@/lib/types";
import { money } from "@/lib/types";
import { artBg } from "./Art";

export type PostItem = Extract<FeedItem, { kind: "photo" }>;

/** Posts from many creators as tiles. A tile opens the post. */
export default function PostGrid({ items }: { items: PostItem[] }) {
  return (
    <div className="grid">
      {items.map(({ photo: p, model }) => (
        <Link key={p.id} href={`/p/${p.id}`} className="tile" style={{ background: artBg(p.hue) }} aria-label={`Post by @${model.handle}`}>
          {p.previewUrl ? <img src={p.previewUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ filter: "blur(8px)" }}>🦶</span>}
          {p.mediaType === "video" && <span className="exp">▶ Video</span>}
          <div className="lock"><span className="conv-last" style={{ fontSize: 12 }}>@{model.handle}</span><span>{p.sample ? "Sample" : p.priceCents === 0 ? "Free" : `🔒${money(p.priceCents)}`}</span></div>
        </Link>
      ))}
    </div>
  );
}
