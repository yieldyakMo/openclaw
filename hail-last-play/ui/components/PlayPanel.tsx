"use client";

import { useState } from "react";
import { fromRaw, parseUiAmount } from "@/lib/utils";

export default function PlayPanel({ mainPotRaw, onPlay, playState, disabled }: any) {
  const [tier, setTier] = useState<"short" | "deep">("short");
  const [stake, setStake] = useState("1");
  const parsed = parseUiAmount(stake);
  const canPlay = !disabled && !parsed.error && parsed.raw !== null && parsed.raw > 0n;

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
        <button disabled={!canPlay} onClick={() => onPlay(tier, parsed.raw)}>Play</button>
      </div>
      {parsed.error && <p className="muted">{parsed.error}</p>}
      {playState?.status === "submitting" && <p className="muted">Submitting…</p>}
      {playState?.status === "pending_vrf" && <p className="muted">VRF pending…</p>}
      {playState?.status === "error" && <p className="muted">Error: {playState.error}</p>}
    </section>
  );
}
