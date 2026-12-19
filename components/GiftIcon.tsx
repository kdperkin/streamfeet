"use client";
import { useEffect, useState } from "react";
import type { Gift } from "@/lib/types";

/**
 * A gift's animation. Drop a real GIF at public/gifts/<gift id>.gif (rose, polish, heels, crown, diamond)
 * and it shows automatically. Until then a bouncing emoji is the mockup.
 */
export default function GiftIcon({ gift, size = 36 }: { gift: Gift; size?: number }) {
  const [gif, setGif] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setGif(true);
    img.src = `/gifts/${gift.id}.gif`;
  }, [gift.id]);
  if (gif) return <img src={`/gifts/${gift.id}.gif`} alt={gift.name} width={size} height={size} style={{ objectFit: "contain" }} />;
  return <span className="gift-anim" style={{ fontSize: size * 0.8, lineHeight: `${size}px` }} aria-label={gift.name}>{gift.emoji}</span>;
}
