"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "./SettingsUI";

/** Creator studio: delete a saved live. Asks once more, because it can't be undone. */
export default function DeleteLive({ id }: { id: string }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState("");
  const del = async () => {
    const j = await send(`/api/streams/${id}`, {}, "DELETE");
    if (j.error || j.demo) { setSure(false); return setMsg(j.error ?? "Demo mode: not deleted."); }
    router.refresh();
  };
  return (
    <div className="row" style={{ justifyContent: "flex-start", marginTop: 4 }}>
      {sure ? <><button className="link" style={{ color: "#ff5c7f" }} onClick={del}>Delete for good</button><button className="link" onClick={() => setSure(false)}>Keep it</button></>
        : <button className="link" onClick={() => setSure(true)}>Delete this live</button>}
      {msg && <span className="muted">{msg}</span>}
    </div>
  );
}
