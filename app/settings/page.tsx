"use client";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/Art";
import { Head, Row, send, useMe } from "@/components/SettingsUI";

type Item = { icon: string; label: string; href: string; value?: string; keys?: string };
const ID_VALUE: Record<string, string> = { verified: "Verified", pending: "In review", rejected: "Not approved", none: "Not started" };

/** Settings home, laid out like Instagram: search, account, then grouped rows. Fans and creators see their own groups. */
export default function Settings() {
  const [me] = useMe();
  const [q, setQ] = useState("");
  if (!me) return <div className="page"><p className="muted">Loading…</p></div>;
  if (me.error) return <div className="page"><h1>Settings</h1><p>{me.error}</p><Link href="/login?next=/settings" className="cta">Log in</Link></div>;
  const creator = me.role === "model";

  const groups: [string, Item[]][] = [
    ["Your account", [
      { icon: "👤", label: "Edit profile", href: "/settings/edit", keys: "photo name username handle bio" },
      { icon: "🔐", label: "Password and security", href: "/settings/password", keys: "log out devices email" },
      { icon: "➕", label: "Following", href: "/settings/following", keys: "follow unfollow creators" },
      { icon: "🔔", label: "Notifications", href: "/settings/notifications", keys: "dots messages live" },
    ]],
    creator
      ? ["For creators", [
        { icon: "📊", label: "Creator studio", href: "/creator", keys: "earnings dashboard sales" },
        { icon: "📣", label: "Shout-outs and tags", href: "/creator/mentions", keys: "shares mentions tagged remove creators" },
        { icon: "🎁", label: "Coins, unlocks and tickets", href: "/dashboard?view=fan", keys: "gifts wallet bought fan" },
        { icon: "🖼️", label: "Your posts", href: "/settings/posts", value: String(me.photos.length), keys: "photos videos delete upload" },
        { icon: "🎥", label: "Live settings", href: "/settings/live", keys: "comments blocked words gifts goal moderators mute" },
        { icon: "🏦", label: "Payouts", href: "/settings/payouts", value: me.payoutMethod ? "Connected" : "Not set", keys: "bank paypal paxum money withdraw" },
        { icon: "🪪", label: "Verification", href: "/settings/verification", value: ID_VALUE[me.idStatus] ?? ID_VALUE.none, keys: "id 18+ agreement" },
        { icon: "⭐", label: "Creator Pro and storage", href: "/creator-pro", keys: "subscription space plan" },
      ]]
      : ["Your activity", [
        { icon: "🏠", label: "Your dashboard", href: "/dashboard", keys: "unlocked photos tickets gifts" },
        { icon: "💰", label: "Wallet and payments", href: "/wallet", keys: "coins top up money balance" },
        ...(me.role === "buyer" ? [{ icon: "✨", label: "Become a creator", href: "/onboarding", keys: "model sell switch account type" }] : []),
      ]],
    ["Privacy", [
      ...(creator ? [{ icon: "🔍", label: "Search visibility", href: "/settings/privacy", keys: "hide account private find" }] : []),
      { icon: "💬", label: "Messages", href: "/settings/messages", keys: "dm who can message read receipts seen" },
      { icon: "🚫", label: "Blocked accounts", href: "/settings/blocked", keys: "unblock" },
    ]],
  ];
  const t = q.trim().toLowerCase();
  const shown = groups.map(([g, items]) => [g, items.filter((i) => !t || `${i.label} ${i.keys ?? ""}`.toLowerCase().includes(t))] as const).filter(([, i]) => i.length);
  const signOut = async () => { const j = await send("/api/auth/signout", {}); if (!j.error) location.href = "/login"; };

  return (
    <div className="page">
      <Head title="Settings" back={`/u/${me.handle}`} />
      <div className="search-box"><span aria-hidden="true">🔍</span>
        <input type="search" aria-label="Search settings" placeholder="Search settings" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!t && (
        <Link href="/settings/edit" className="set-row">
          <Avatar name={me.displayName || me.handle} hue={330} url={me.avatarUrl} size={56} />
          <span className="t"><b>{me.displayName || me.handle}</b><small>@{me.handle} · {creator ? "Creator" : me.role === "admin" ? "Admin" : "Fan"} account</small></span>
          <span className="v" aria-hidden="true">›</span>
        </Link>
      )}
      {shown.map(([g, items]) => (
        <section key={g}><div className="set-sep" /><h2 className="set-group">{g}</h2>
          {items.map(({ keys: _, ...i }) => <Row key={i.href} {...i} />)}</section>
      ))}
      {shown.length === 0 && <p className="muted" style={{ textAlign: "center" }}>No settings match “{q}”.</p>}
      {!t && <><div className="set-sep" /><button className="set-row" style={{ color: "#ff5c7f", marginTop: 8 }} onClick={signOut}>Log out</button></>}
    </div>
  );
}
