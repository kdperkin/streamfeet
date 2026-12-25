"use client";
import { useEffect, useState } from "react";
import { MAX_WORDS, MAX_WORD_LENGTH, type LiveSettings } from "@/lib/live-settings";
import { GIFTS, money } from "@/lib/types";
import { Avatar } from "./Art";
import { send, Toggle } from "./SettingsUI";

type Mod = { id: string; handle: string; avatarUrl: string | null };
const WHO: [LiveSettings["whoCanComment"], string][] = [["everyone", "Everyone"], ["followers", "Followers"], ["none", "No one"]];

/** A creator's live settings. Used in Settings and inside the Go live screen. Every change saves right away. */
export default function LiveSettingsForm({ onSaved }: { onSaved?: (s: LiveSettings) => void }) {
  const [s, setS] = useState<LiveSettings | null>(null);
  const [mods, setMods] = useState<Mod[]>([]);
  const [word, setWord] = useState("");
  const [goal, setGoal] = useState({ gift: GIFTS[0].id, count: "20" });
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch("/api/live-settings").then((r) => r.json()).then(({ moderators, ...j }) => {
      if (j.error) return setMsg(j.error);
      setS(j); setMods(moderators ?? []);
      if (j.goal) setGoal({ gift: j.goal.gift, count: String(j.goal.count) });
    }).catch(() => setMsg("No connection. Try again."));
  }, []);
  if (!s) return <p className="muted" role="status">{msg || "Loading…"}</p>;

  const save = async (change: Partial<LiveSettings>, done = "Saved") => {
    const before = s, next = { ...s, ...change };
    setS(next); setMsg("");
    const j = await send("/api/live-settings", change, "PATCH");
    if (j.error) { setS(before); return setMsg(j.error); }
    setMsg(j.demo ? "Demo mode: not saved." : done); onSaved?.(next);
  };
  const addWord = () => {
    const w = word.trim().toLowerCase();
    if (!w) return;
    if (s.blockedWords.length >= MAX_WORDS) return setMsg(`You can block up to ${MAX_WORDS} words`);
    setWord("");
    if (!s.blockedWords.includes(w)) save({ blockedWords: [...s.blockedWords, w] }, `"${w}" is blocked`);
  };
  const saveGoal = () => {
    const count = Number(goal.count);
    if (!Number.isInteger(count) || count < 1 || count > 10000) return setMsg("Pick a number from 1 to 10,000");
    save({ goal: { gift: goal.gift, count } }, "Gift goal saved");
  };
  const unmod = async (m: Mod) => {
    const j = await send("/api/live-settings/moderators", { userId: m.id }, "DELETE");
    if (j.error) return setMsg(j.error);
    setMods((l) => l.filter((x) => x.id !== m.id)); setMsg(`@${m.handle} is no longer a moderator`);
  };

  return (
    <div className="live-set">
      <h2>Who can comment</h2>
      <div className="seg" role="radiogroup" aria-label="Who can comment">
        {WHO.map(([k, label]) => <button key={k} role="radio" aria-checked={s.whoCanComment === k} className={s.whoCanComment === k ? "on" : ""} onClick={() => save({ whoCanComment: k })}>{label}</button>)}
      </div>

      <Toggle label="Gifts" sub="Fans can send you gifts during your lives" on={s.giftsOn} onChange={(giftsOn) => save({ giftsOn })} />

      <h2>Gift goal</h2>
      <p className="muted">Shown on your live with a progress bar.{s.giftsOn ? "" : " Hidden while gifts are off."}</p>
      <div className="fields">
        <select aria-label="Gift" value={goal.gift} onChange={(e) => setGoal({ ...goal, gift: e.target.value })}>
          {GIFTS.map((g) => <option key={g.id} value={g.id}>{g.name} ({money(g.priceCents)})</option>)}
        </select>
        <input type="number" inputMode="numeric" min={1} max={10000} aria-label="How many" value={goal.count} onChange={(e) => setGoal({ ...goal, count: e.target.value })} />
        <button className="cta" onClick={saveGoal}>{s.goal ? "Update" : "Set goal"}</button>
      </div>
      {s.goal && <button className="link" onClick={() => save({ goal: null }, "Gift goal removed")}>Remove goal</button>}

      <h2>Blocked words</h2>
      <p className="muted">Comments with these words are never shown. Fans can&apos;t see your list.</p>
      <form className="fields" onSubmit={(e) => { e.preventDefault(); addWord(); }}>
        <input value={word} maxLength={MAX_WORD_LENGTH} aria-label="Word to block" placeholder="Add a word or phrase" autoComplete="off" onChange={(e) => setWord(e.target.value)} />
        <button className="cta">Block</button>
      </form>
      <div className="chips">
        {s.blockedWords.map((w) => <button key={w} aria-label={`Unblock ${w}`} onClick={() => save({ blockedWords: s.blockedWords.filter((x) => x !== w) }, `"${w}" is allowed again`)}>{w} ✕</button>)}
      </div>

      <h2>Moderators</h2>
      <p className="muted">Moderators can mute people in all your lives. To add one, tap their comment during a live.</p>
      {mods.map((m) => (
        <div key={m.id} className="set-row"><Avatar name={m.handle} hue={250} url={m.avatarUrl} size={40} /><span className="t">@{m.handle}</span>
          <button className="cta ghost" style={{ marginTop: 0 }} onClick={() => unmod(m)}>Remove</button></div>
      ))}
      <p className="muted saved" role="status">{msg}</p>
    </div>
  );
}
