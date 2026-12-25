"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Art";
import FollowButton from "@/components/FollowButton";
import LiveSettingsForm from "@/components/LiveSettingsForm";
import PayoutAccount from "@/components/PayoutAccount";
import { Head, type Me, send, Toggle, useMe } from "@/components/SettingsUI";
import type { UserSettings } from "@/lib/settings";
import { supabaseBrowser } from "@/lib/supabase/client";
import { money } from "@/lib/types";

type P = { me: Me; setMe: (m: Me) => void };
/** title, who sees it, screen */
const SECTIONS: Record<string, [string, "all" | "creator", (p: P) => React.ReactNode]> = {
  edit: ["Edit profile", "all", EditProfile],
  password: ["Password and security", "all", Password],
  notifications: ["Notifications", "all", Notifications],
  privacy: ["Search visibility", "creator", Privacy],
  messages: ["Messages", "all", Messages],
  following: ["Following", "all", Following],
  blocked: ["Blocked accounts", "all", Blocked],
  payouts: ["Payouts", "creator", Payouts],
  live: ["Live settings", "creator", () => <LiveSettingsForm />],
  verification: ["Verification", "creator", Verification],
  posts: ["Your posts", "creator", Posts],
};

/** One settings screen, opened from the list at /settings. */
export default function SettingsSection() {
  const { section } = useParams<{ section: string }>();
  const [me, setMe] = useMe();
  const s = Object.hasOwn(SECTIONS, section) ? SECTIONS[section] : undefined;
  if (!s) return <div className="page"><Head title="Settings" back="/settings" /><p className="muted">That setting doesn&apos;t exist.</p></div>;
  const [title, who, Screen] = s;
  return (
    <div className="page">
      <Head title={title} back="/settings" />
      {!me ? <p className="muted">Loading…</p>
        : me.error ? <><p>{me.error}</p><Link href={`/login?next=/settings/${section}`} className="cta">Log in</Link></>
        : who === "creator" && me.role !== "model" ? <><p className="muted">This is for creator accounts.</p>{me.role === "buyer" && <Link href="/onboarding" className="cta">Become a creator</Link>}</>
        : <Screen me={me} setMe={setMe} />}
    </div>
  );
}

const Note = ({ text }: { text: string }) => <p className="muted" role="status" style={{ minHeight: 18 }}>{text}</p>;

function EditProfile({ me, setMe }: P) {
  const [f, setF] = useState({ handle: me.handle, displayName: me.displayName, bio: me.bio });
  const [avatar, setAvatar] = useState(me.avatarUrl);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const upload = async (x?: File) => {
    if (!x) return;
    setMsg("Uploading…");
    const fd = new FormData(); fd.set("file", x);
    const j = await fetch("/api/profile/avatar", { method: "POST", body: fd }).then((r) => r.json()).catch(() => ({ error: "Couldn't upload. Try again." }));
    if (!j.error) setAvatar(URL.createObjectURL(x));
    setMsg(j.error ?? "Photo updated ✓");
  };
  const save = async () => {
    setBusy(true);
    const j = await send("/api/profile", f, "PATCH");
    setBusy(false); setMsg(j.error ?? "Saved ✓");
    if (!j.error) setMe({ ...me, ...f });
  };
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 16 }}>
        <Avatar name={f.displayName || me.handle} hue={330} url={avatar} size={92} />
        <button className="tap" style={{ color: "var(--pink)", fontWeight: 700 }} onClick={() => file.current?.click()}>Change photo</button>
        <span className="muted">Square image, up to 5MB</span>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
      </div>
      <label className="set-field"><span>Name</span><input value={f.displayName} maxLength={40} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></label>
      <label className="set-field"><span>Username</span><input value={f.handle} maxLength={24} autoCapitalize="none" autoCorrect="off"
        onChange={(e) => setF({ ...f, handle: e.target.value.toLowerCase() })} /></label>
      <label className="set-field"><span>Bio ({f.bio.length}/300)</span><textarea rows={4} maxLength={300} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
      <button className="cta full" onClick={save} disabled={busy}>Save</button>
      <Note text={msg} />
    </>
  );
}

function Password({ me }: P) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState("");
  const [out, setOut] = useState("");
  const change = async () => {
    if (pw.length < 8 || pw.length > 72) return setMsg("Password must be 8 to 72 characters");
    if (pw !== pw2) return setMsg("The passwords don't match");
    if (me.demo) return setMsg("Demo mode: accounts are off.");
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setMsg(error ? error.message : "Password changed ✓");
    if (!error) { setPw(""); setPw2(""); }
  };
  const others = async () => {
    if (me.demo) return setOut("Demo mode: accounts are off.");
    const { error } = await supabaseBrowser().auth.signOut({ scope: "others" });
    setOut(error ? "Couldn't log out the other devices. Try again." : "Other devices will be logged out within an hour ✓");
  };
  return (
    <>
      <div className="set-row"><span className="t">Email<small>{me.email}</small></span></div>
      <h2 className="set-group">Change password</h2>
      <form onSubmit={(e) => { e.preventDefault(); change(); }}>
        <input type="email" autoComplete="username" value={me.email ?? ""} readOnly hidden />
        <label className="set-field"><span>New password (8+ characters)</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <label className="set-field"><span>New password again</span><input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
        <button className="cta full">Change password</button>
      </form>
      <Note text={msg} />
      <h2 className="set-group">Where you&apos;re logged in</h2>
      <button className="cta ghost full" onClick={others}>Log out of all other devices</button>
      <Note text={out} />
    </>
  );
}

/** Loads my settings and saves each change right away; a failed save flips the control back. */
function useSettings() {
  const [s, setS] = useState<UserSettings | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then((j) => (j.error ? setMsg(j.error) : setS(j))).catch(() => setMsg("No connection. Try again."));
  }, []);
  const save = async <K extends keyof UserSettings>(k: K, v: UserSettings[K]) => {
    const before = s![k];
    setS((x) => ({ ...x!, [k]: v })); setMsg("");
    const j = await send("/api/settings", { [k]: v }, "PATCH");
    if (j.error) setS((x) => ({ ...x!, [k]: before }));
    setMsg(j.error ?? "Saved ✓");
  };
  return { s, msg, save };
}

function Notifications() {
  const { s, msg, save } = useSettings();
  return (
    <>
      <p className="muted">Red dots on the bottom menu inside the app.</p>
      {s && <>
        <Toggle label="New messages" sub="A dot on Messages when you have unread chats" on={s.notifyMessages} onChange={(v) => save("notifyMessages", v)} />
        <Toggle label="Someone you follow is live" sub="A dot on Search when a creator you follow is live" on={s.notifyLive} onChange={(v) => save("notifyLive", v)} />
      </>}
      <Note text={msg || (s ? "" : "Loading…")} />
    </>
  );
}

function Privacy() {
  const { s, msg, save } = useSettings();
  return (
    <>
      {s && <Toggle label="Show me in search" sub="Fans can find you by name, username or bio. Turn this off to hide from search. Your profile and posts still show to anyone who has your link, and in the Home feed."
        on={s.showInSearch} onChange={(v) => save("showInSearch", v)} />}
      <Note text={msg || (s ? "" : "Loading…")} />
    </>
  );
}

function Messages({ me }: P) {
  const { s, msg, save } = useSettings();
  const creator = me.role === "model";
  const options: [UserSettings["allowDms"], string, string][] = [
    ["everyone", creator ? "Everyone" : "Any creator", creator ? "Any fan or creator" : "Every creator on Streamfeet"],
    ["customers", creator ? "Paying fans only" : "Creators you've paid", creator ? "People who bought a post or ticket, or sent you a gift" : "You bought from them or sent them a gift"],
    ["none", "No one", "Only you can start a chat"],
  ];
  return (
    <>
      {s && <>
        <div role="radiogroup" aria-labelledby="dm-h">
          <h2 className="set-group" id="dm-h">Who can start a chat with you</h2>
          {options.map(([v, label, sub]) => (
            <label key={v} className="set-row"><span className="t">{label}<small>{sub}</small></span>
              <input type="radio" name="dms" checked={s.allowDms === v} onChange={() => save("allowDms", v)} /></label>
          ))}
        </div>
        <p className="muted">Chats you already have stay open. To stop one, block that person.</p>
        <Toggle label="Read receipts" sub="Let people see when you've read their messages" on={s.readReceipts} onChange={(v) => save("readReceipts", v)} />
      </>}
      <Note text={msg || (s ? "" : "Loading…")} />
    </>
  );
}

type BlockedUser = { id: string; handle: string | null; displayName: string; avatarUrl: string | null };
function Blocked() {
  const [list, setList] = useState<BlockedUser[] | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch("/api/block").then((r) => r.json()).then((j) => (Array.isArray(j) ? setList(j) : setMsg(j.error))).catch(() => setMsg("No connection. Try again."));
  }, []);
  const unblock = async (u: BlockedUser) => {
    const j = await send("/api/block", { userId: u.id, block: false });
    if (j.error) return setMsg(j.error);
    setList((l) => l!.filter((x) => x.id !== u.id)); setMsg(`${u.displayName} is unblocked`);
  };
  return (
    <>
      <p className="muted">Blocked people can&apos;t message you, and you won&apos;t find each other in search. To block someone, open their profile and tap ⋯.</p>
      {list?.map((u) => (
        <div key={u.id} className="set-row"><Avatar name={u.displayName} hue={250} url={u.avatarUrl} size={44} />
          <span className="t">{u.displayName}{u.handle && <small>@{u.handle}</small>}</span>
          <button className="cta ghost" style={{ marginTop: 0 }} onClick={() => unblock(u)}>Unblock</button></div>
      ))}
      {list?.length === 0 && !msg && <p className="muted" style={{ textAlign: "center", marginTop: 32 }}>You haven&apos;t blocked anyone.</p>}
      <Note text={msg || (list ? "" : "Loading…")} />
    </>
  );
}

function Following() {
  const [list, setList] = useState<BlockedUser[] | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch("/api/follow").then((r) => r.json()).then((j) => (Array.isArray(j) ? setList(j) : setMsg(j.error))).catch(() => setMsg("No connection. Try again."));
  }, []);
  return (
    <>
      <p className="muted">Only you can see who you follow. Creators see their total number of followers.</p>
      {list?.map((u) => (
        <div key={u.id} className="set-row">
          <Link href={u.handle ? `/u/${u.handle}` : "#"} className="hit"><Avatar name={u.displayName} hue={250} url={u.avatarUrl} size={44} />
            <span className="t">{u.displayName}{u.handle && <small style={{ display: "block" }} className="muted">@{u.handle}</small>}</span></Link>
          <FollowButton creatorId={u.id} following small /></div>
      ))}
      {list?.length === 0 && <p className="muted" style={{ textAlign: "center", marginTop: 32 }}>You don&apos;t follow anyone yet.</p>}
      <Note text={msg || (list ? "" : "Loading…")} />
    </>
  );
}

function Payouts({ me, setMe }: P) {
  return (
    <>
      <p className="muted">Where your withdrawals are sent. Only you and Streamfeet can see this.</p>
      <PayoutAccount method={me.payoutMethod} destination={me.payoutDestination} connected={me.payoutConnected}
        onSaved={(method, destination) => setMe({ ...me, payoutMethod: method, payoutDestination: destination, payoutConnected: false })} />
      <Link href="/wallet" className="cta ghost full">Go to my earnings</Link>
    </>
  );
}

function Verification({ me }: P) {
  const label: Record<string, string> = { verified: "Verified ✓", pending: "In review", rejected: "Not approved", none: "Not started" };
  const ok = me.idStatus === "verified";
  return (
    <>
      <div className="set-row"><span className="t">18+ ID check<small>You need this to post and go live</small></span><span className={`status${ok ? " ok" : ""}`}>{label[me.idStatus] ?? label.none}</span></div>
      <div className="set-row"><span className="t">Creator agreement<small>Your signed content and consent form</small></span><span className={`status${me.consented ? " ok" : ""}`}>{me.consented ? "Signed ✓" : "Not signed"}</span></div>
      {!ok && me.idStatus !== "pending" && <Link href="/verify" className="cta full">{me.idStatus === "rejected" ? "See why and retry" : "Verify my ID"}</Link>}
      {!me.consented && <Link href="/onboarding" className="cta ghost full">Sign agreement</Link>}
    </>
  );
}

function Posts({ me, setMe }: P) {
  const [msg, setMsg] = useState("");
  const [ask, setAsk] = useState<string | null>(null); // post waiting for a second tap
  const label: Record<string, string> = { approved: "Live", pending_review: "In review", rejected: "Rejected" };
  const remove = async (id: string) => {
    if (ask !== id) return setAsk(id);
    const j = await fetch(`/api/photos/${id}`, { method: "DELETE" }).then((r) => r.json()).catch(() => ({ error: "No connection. Try again." }));
    setAsk(null);
    if (j.error) return setMsg(j.error);
    setMe({ ...me, photos: me.photos.filter((p) => p.id !== id) }); setMsg("Post deleted");
  };
  return (
    <>
      <Link href="/upload" className="cta full" style={{ marginTop: 0 }}>+ New post</Link>
      <Note text={msg} />
      {me.photos.length === 0 && <p className="muted" style={{ textAlign: "center" }}>No posts yet.</p>}
      {me.photos.map((p) => (
        <div key={p.id} className="set-row">
          <span className="t">{p.caption || "Untitled"}<small>{p.price_cents === 0 ? "Free" : money(p.price_cents)} · ♥ {p.likes_count}</small></span>
          <span className={`status${p.status === "approved" ? " ok" : ""}`}>{label[p.status] ?? p.status}</span>
          <button className="tap" style={{ color: ask === p.id ? "#ff5c7f" : "var(--muted)", fontSize: 14 }} onClick={() => remove(p.id)}>{ask === p.id ? "Delete?" : "Delete"}</button>
        </div>
      ))}
    </>
  );
}
