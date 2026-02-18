"use client";

import { useState } from "react";
import { fromRaw, toRaw } from "@/lib/utils";

export default function PlayPanel({ mainPotRaw, onPlay, playState }: any) {
  const [tier, setTier] = useState<"short" | "deep">("short");
  const [stake, setStake] = useState("1");

  return (
    <section className="card">
      <h2>Play (Instant)</h2>
      <p className="muted">Main Pot: {fromRaw(mainPotRaw)} HAIL</p>
      <div className="row" style={{ marginTop: 12 }}>
        <button onClick={() => setTier("short")}>SHORT</button>
        <button onClick={() => setTier("deep")}>DEEP</button>
      </div>
      <div style={{ marginTop: 12 }}>
        <input value={stake} onChange={(e) => setStake(e.target.value)} placeholder="1.0" />
      </div>
      <div style={{ marginTop: 12 }}>
        <button onClick={() => onPlay(tier, toRaw(stake))}>Play</button>
      </div>
      {playState?.status === "pending_vrf" && <p className="muted">VRF pending…</p>}
    </section>
  );
}
