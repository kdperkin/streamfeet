import type { CreatorPlan } from "@/lib/types";

export const fmtBytes = (b: number) => b >= 1e9 ? `${+(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`;
/** 5400 -> "1h 30m" */
export const fmtHours = (s: number) => { const m = Math.round(s / 60); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`; };
export const planFull = (p: CreatorPlan) => (p.maxPosts !== null && p.posts >= p.maxPosts) || p.bytes >= p.maxBytes;

/** How much of the plan is used: one bar for storage, one for posts when posts are limited. */
export default function StorageMeter({ plan }: { plan: CreatorPlan }) {
  const bar = (label: string, used: number, max: number, text: string) => {
    const pct = Math.min(100, Math.round((used / max) * 100));
    return (
      <div style={{ marginTop: 10 }}>
        <div className="row"><span>{label}</span><span className="muted">{text}</span></div>
        <div className="meter" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className={pct >= 90 ? "hot" : ""} style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };
  return (
    <>
      {plan.maxPosts !== null ? bar("Posts", plan.posts, plan.maxPosts, `${plan.posts} of ${plan.maxPosts}`)
        : <div className="row" style={{ marginTop: 10 }}><span>Posts</span><span className="muted">{plan.posts} · no limit</span></div>}
      {bar("Storage", plan.bytes, plan.maxBytes, `${fmtBytes(plan.bytes)} of ${fmtBytes(plan.maxBytes)}`)}
      {plan.maxLiveSeconds !== undefined && bar("Saved lives", plan.liveSeconds ?? 0, plan.maxLiveSeconds, `${fmtHours(plan.liveSeconds ?? 0)} of ${fmtHours(plan.maxLiveSeconds)}`)}
    </>
  );
}
