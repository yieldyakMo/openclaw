"use client";

import { useMemo, useState } from "react";
import { countdownLabel, findMyWinnerIndex, fromRaw, toRaw } from "@/lib/utils";

export default function HailMaryPanel({ weeklyPotRaw, weeklyCloseTs, weeklyRound, walletPk, onEnter, onClaim, weekId }: any) {
  const [stake, setStake] = useState("1");
  const winnerIndex = useMemo(() => findMyWinnerIndex(weeklyRound, walletPk?.toBase58?.() || null), [weeklyRound, walletPk]);

  return (
    <section className="card">
      <h2>HAIL MARY</h2>
      <p className="muted">Weekly Pot: {fromRaw(weeklyPotRaw)} HAIL</p>
      <p className="muted">Countdown: {countdownLabel(weeklyCloseTs || 0)}</p>
      <div style={{ marginTop: 12 }}>
        <input value={stake} onChange={(e) => setStake(e.target.value)} placeholder="1.0" />
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button onClick={() => onEnter(weekId, toRaw(stake))}>Enter Weekly</button>
        <button disabled={winnerIndex === null} onClick={() => onClaim(weekId, winnerIndex)}>Claim Prize</button>
      </div>
      <p className="muted">Winner slot: {winnerIndex === null ? "none" : winnerIndex + 1}</p>
    </section>
  );
}
