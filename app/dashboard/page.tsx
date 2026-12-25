import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { isDemo } from "@/lib/config";
import { supabaseServer } from "@/lib/supabase/server";
import { GIFTS, money } from "@/lib/types";
import CoinTopup from "@/components/CoinTopup";
import GiftIcon, { GiftBox } from "@/components/GiftIcon";

export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const previewBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/previews`;

/** Fan dashboard: wallet, who's live, what you've unlocked. Creators land in the Creator studio at /creator, and open this one with ?view=fan: they can buy, gift and join lives too. */
export default async function FanDashboard({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await getMe();
  if (!me) redirect("/login?next=/dashboard");
  if (me.role === "model" && !isDemo && (await searchParams).view !== "fan") redirect("/creator"); // demo (no keys) shows both dashboards for previews

  let balance = 0, unlocked: any[] = [], tickets: any[] = [], txns: any[] = [], liveNow: any[] = [];
  if (isDemo) {
    balance = 2500;
    liveNow = [{ id: "s1", title: "Sunday soles", profiles: { handle: "rosiesoles" } }];
  } else {
    const sb = await supabaseServer();
    const [w, pur, tix, tx, live] = await Promise.all([
      sb.from("wallets").select("balance_cents").eq("user_id", me.id).maybeSingle(),
      sb.from("purchases").select("created_at, photos(id, caption, preview_path, profiles(handle))").eq("buyer_id", me.id).order("created_at", { ascending: false }).limit(12),
      sb.from("stream_tickets").select("created_at, streams(id, title, profiles!streams_model_id_fkey(handle))").eq("user_id", me.id).order("created_at", { ascending: false }).limit(10),
      sb.from("wallet_txns").select("kind, amount_cents, note, created_at").eq("user_id", me.id).order("created_at", { ascending: false }).limit(5),
      sb.from("streams").select("id, title, profiles!streams_model_id_fkey(handle)").eq("status", "live").order("started_at", { ascending: false }).limit(10),
    ]);
    balance = w.data?.balance_cents ?? 0;
    unlocked = pur.data ?? []; tickets = tix.data ?? []; txns = tx.data ?? []; liveNow = live.data ?? [];
  }

  return (
    <div className="page">
      <div className="row"><h1 style={{ margin: 0 }}>Hey @{me.handle} 👋</h1>
        {me.role === "admin" && <Link href="/ceo" className="cta ghost" style={{ marginTop: 0 }}>CEO dashboard</Link>}</div>

      <div className="card" style={{ background: "linear-gradient(135deg, rgba(34,229,255,.18), rgba(157,49,247,.28))", marginTop: 12 }}>
        <div className="muted">Wallet balance</div>
        <div style={{ fontSize: 40, fontWeight: 900, margin: "2px 0 4px" }}>{money(balance)}</div>
        <p className="muted" style={{ margin: 0 }}>Load coins ($10 minimum), then send gifts to creators while they're live.</p>
        <CoinTopup />
      </div>

      <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><GiftBox /> Gifts you can send</h2>
      <p className="muted" style={{ marginTop: 0 }}>Open a live and tap the gift button. The price comes out of your balance. The creator gets 80% and Streamfeet keeps 20%.</p>
      <div className="gift-grid" style={{ marginBottom: 16 }}>
        {GIFTS.map((g) => (
          <div key={g.id} className="mini" style={{ alignItems: "center", textAlign: "center" }}>
            <GiftIcon gift={g} size={44} /><span style={{ fontSize: 12 }}>{g.name}</span><b>{money(g.priceCents)}</b>
          </div>
        ))}
      </div>

      <h2>🔴 Live now: watch and send gifts</h2>
      <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
        {liveNow.map((l) => (
          <Link key={l.id} href={`/live/${l.id}`} className="card" style={{ minWidth: 140, marginBottom: 0 }}>
            <b>@{l.profiles?.handle}</b><div className="muted" style={{ fontSize: 12 }}>{l.title || "Live"}</div>
          </Link>
        ))}
        {liveNow.length === 0 && <p className="muted">Nobody is live right now. Check back soon.</p>}
      </div>

      <div className="row" style={{ marginTop: 12 }}><h2 style={{ margin: 0 }}>My unlocked photos</h2><Link href="/" className="muted">Browse</Link></div>
      {unlocked.length === 0 && <p className="muted">Photos you unlock show up here.</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, margin: "8px 0 12px" }}>
        {unlocked.map((u, i) => u.photos && (
          <Link key={i} href={`/u/${u.photos.profiles?.handle ?? ""}`} title={u.photos.caption}
            style={{ aspectRatio: "3/4", borderRadius: 10, background: `#0e0e12 center/cover url(${u.photos.preview_path ? `${previewBase()}/${u.photos.preview_path}` : ""})` }} />
        ))}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>My live tickets</h2>
        {tickets.length === 0 && <p className="muted">Paid lives you join show up here. Replays stay up while the creator keeps them on their profile.</p>}
        {tickets.map((t, i) => t.streams && (
          <Link key={i} href={`/live/${t.streams.id}`} className="row" style={{ padding: "6px 0" }}>
            <span>@{t.streams.profiles?.handle} · {t.streams.title || "Live"}</span><span className="muted">{day(t.created_at)}</span>
          </Link>
        ))}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Recent activity</h2>
        {txns.length === 0 && <p className="muted">No activity yet.</p>}
        {txns.map((t, i) => (
          <div className="row" key={i}><span>{t.note || t.kind}</span>
            <span style={{ color: t.amount_cents > 0 ? "var(--ok)" : undefined }}>{t.amount_cents > 0 ? "+" : ""}{money(t.amount_cents)}</span></div>
        ))}
      </div>
      {me.role !== "buyer" && <Link href="/creator" className="muted">Open creator studio</Link>}
    </div>
  );
}
