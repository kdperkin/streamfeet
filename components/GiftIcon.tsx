import type { Gift } from "@/lib/types";

/** A gift's custom art: public/gifts/<gift id>.svg. `float` adds the gentle bob used in the gift menu. */
export default function GiftIcon({ gift, size = 36, float = false }: { gift: Pick<Gift, "id" | "name">; size?: number; float?: boolean }) {
  return <img src={`/gifts/${gift.id}.svg`} alt={gift.name} width={size} height={size} className={float ? "gift-anim" : undefined} />;
}

/** The gift box used on "send a gift" buttons and headings. */
export const GiftBox = ({ size = 28 }: { size?: number }) => <img src="/gifts/giftbox.svg" alt="" width={size} height={size} />;
