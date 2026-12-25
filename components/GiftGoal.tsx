import type { RoomState } from "@/lib/live-events";
import { GIFTS } from "@/lib/types";
import GiftIcon from "./GiftIcon";

/** The creator's gift goal at the top of the live, with a bar that fills as gifts arrive. */
export default function GiftGoal({ state, counts }: { state: RoomState; counts: Record<string, number> }) {
  const gift = GIFTS.find((g) => g.id === state.goal?.gift);
  if (!state.goal || !gift || state.giftsOff) return null;
  const { count } = state.goal, have = counts[gift.id] ?? 0, met = have >= count;
  return (
    <div className="goal" role="progressbar" aria-label={`Gift goal: ${gift.name}`} aria-valuenow={Math.min(have, count)} aria-valuemin={0} aria-valuemax={count}>
      <GiftIcon gift={gift} size={24} />
      <span><small>{met ? "Goal reached 🎉" : "Gift goal"} <b>{have.toLocaleString()}/{count.toLocaleString()}</b></small>
        <i><u style={{ width: `${Math.min(100, (have / count) * 100)}%` }} /></i></span>
    </div>
  );
}
