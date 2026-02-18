"use client";

import { useMemo, useState } from "react";
import { countdownLabel, findMyWinnerIndex, fromRaw, parseUiAmount } from "@/lib/utils";

export default function HailMaryPanel({ weeklyPotRaw, weeklyCloseTs, weeklyRound, walletPk, onEnter, onClaim, weekId, disabled }: any) {
  const [stake, setStake] = useState("1");
  const winnerIndex = useMemo(() => findMyWinnerIndex(weeklyRound, walletPk?.toBase58?.() || null), [weeklyRound, walletPk]);
  const parsed = parseUiAmount(stake);
  const canEnter = !disabled && !parsed.error && parsed.raw !== null && parsed.raw > 0n;
  const canClaim = !disabled && winnerIndex !== null;

  return (
    <section className="card">
      <h2>HAIL MARY</h2>
      <p className="muted">Weekly Pot: {fromRaw(weeklyPotRaw)} HAIL</p>
      <p className="muted">Countdown: {countdownLabel(weeklyCloseTs || 0)}</p>
      <div style={{ marginTop: 12 }}>
        <input value={stake} onChange={(e) => setStake(e.target.value)} placeholder="1.0" />
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button disabled={!canEnter} onClick={() => onEnter(weekId, parsed.raw)}>Enter Weekly</button>
        <button disabled={!canClaim} onClick={() => onClaim(weekId, winnerIndex)}>Claim Prize</button>
      </div>
      {parsed.error && <p className="muted">{parsed.error}</p>}
      <p className="muted">Winner slot: {winnerIndex === null ? "none" : winnerIndex + 1}</p>
    </section>
  );
}
