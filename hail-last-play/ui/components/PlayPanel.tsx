"use client";

import { useMemo, useState } from "react";
import { fromRaw, parseUiAmount } from "@/lib/utils";

type PlayCall = "short" | "deep" | "hail";
type Outcome = "idle" | "windup" | "caught" | "missed" | "hail";

const CATCH_RATE: Record<PlayCall, number> = {
  short: 0.72,
  deep: 0.45,
  hail: 0.2,
};

function PixelPlay({ outcome }: { outcome: Outcome }) {
  const ballLeft = useMemo(() => {
    if (outcome === "idle") return "28%";
    if (outcome === "windup") return "52%";
    if (outcome === "caught") return "80%";
    if (outcome === "missed") return "90%";
    return "78%";
  }, [outcome]);

  return (
    <div className={`pixel-scene ${outcome === "hail" ? "is-hail" : ""}`}>
      <div className="pixel-sky" />
      <div className="pixel-crowd" />
      <div className="pixel-field" />
      <div className="pixel-yard-lines" />

      <div className="pixel-player qb">QB</div>
      <div className="pixel-player wr">WR</div>
      <div className="pixel-ball" style={{ left: ballLeft }} />

      {outcome === "hail" && (
        <>
          <div className="firework f1" />
          <div className="firework f2" />
          <div className="firework f3" />
        </>
      )}
    </div>
  );
}

export default function PlayPanel({ mainPotRaw, onPlay, playState, disabled }: any) {
  const [call, setCall] = useState<PlayCall>("short");
  const [stake, setStake] = useState("1");
  const [outcome, setOutcome] = useState<Outcome>("idle");
  const [resultText, setResultText] = useState<string>("Pick a play and launch it.");

  const parsed = parseUiAmount(stake);
  const canPlay = !disabled && !parsed.error && parsed.raw !== null && parsed.raw > 0n;

  const runPlay = async () => {
    if (!canPlay) return;

    setOutcome("windup");
    setResultText("QB drops back…");

    const chainTier: "short" | "deep" = call === "short" ? "short" : "deep";
    void onPlay(chainTier, parsed.raw);

    window.setTimeout(() => {
      const didCatch = Math.random() < CATCH_RATE[call];
      if (call === "hail" && didCatch) {
        setOutcome("hail");
        setResultText("🌟 HAIL MARY COMPLETE! TOUCHDOWN! 🎆");
        return;
      }
      if (didCatch) {
        setOutcome("caught");
        setResultText("✅ PASS CAUGHT");
      } else {
        setOutcome("missed");
        setResultText("❌ PASS MISSED");
      }
    }, 900);
  };

  return (
    <section className="card">
      <h2>Play (Instant)</h2>
      <p className="muted">Main Pot: {fromRaw(mainPotRaw)} HAIL</p>

      <div className="row" style={{ marginTop: 12 }}>
        <button className={call === "short" ? "active-call" : ""} onClick={() => setCall("short")}>SHORT</button>
        <button className={call === "deep" ? "active-call" : ""} onClick={() => setCall("deep")}>DEEP</button>
        <button className={call === "hail" ? "active-call" : ""} onClick={() => setCall("hail")}>HAIL MARY</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <input value={stake} onChange={(e) => setStake(e.target.value)} placeholder="1.0" />
      </div>

      <div style={{ marginTop: 12 }}>
        <button disabled={!canPlay} onClick={runPlay}>Run Play</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <PixelPlay outcome={outcome} />
      </div>
      <p className="muted" style={{ marginTop: 8 }}>{resultText}</p>

      {parsed.error && <p className="muted">{parsed.error}</p>}
      {playState?.status === "submitting" && <p className="muted">Submitting…</p>}
      {playState?.status === "pending_vrf" && <p className="muted">VRF pending…</p>}
      {playState?.status === "error" && <p className="muted">Error: {playState.error}</p>}
    </section>
  );
}
