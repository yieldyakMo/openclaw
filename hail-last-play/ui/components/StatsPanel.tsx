"use client";

import { fromRaw } from "@/lib/utils";

export default function StatsPanel({ totalBurnedRaw, mainPotRaw, weeklyPotRaw }: any) {
  return (
    <section className="card">
      <h2>Stats</h2>
      <p className="muted">Total Burned: {fromRaw(totalBurnedRaw || 0n)} HAIL</p>
      <p className="muted">Main Pot: {fromRaw(mainPotRaw || 0n)} HAIL</p>
      <p className="muted">Weekly Pot: {fromRaw(weeklyPotRaw || 0n)} HAIL</p>
    </section>
  );
}
