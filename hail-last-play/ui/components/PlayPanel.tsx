"use client";

import { useEffect, useMemo, useState } from "react";
import { fromRaw, parseUiAmount } from "@/lib/utils";

type PlayCall = "short" | "deep" | "hail";
type Outcome = "idle" | "windup" | "caught" | "missed" | "hail";

type GameState = {
  score: number;
  streak: number;
  quarter: number;
  clock: number;
};

const CATCH_RATE: Record<PlayCall, number> = {
  short: 0.72,
  deep: 0.45,
  hail: 0.2,
};

const QUARTER_SECONDS = 15 * 60;
const STORAGE_KEY = "hail-last-play-game-state";

function formatClock(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function PixelPlay({ outcome }: { outcome: Outcome }) {
  const ballLeft = useMemo(() => {
    if (outcome === "idle") return "28%";
    if (outcome === "windup") return "52%";
    if (outcome === "caught") return "80%";
    if (outcome === "missed") return "90%";
    return "78%";
  }, [outcome]);

  const showConfetti = outcome === "caught" || outcome === "hail";

  return (
    <div className={`pixel-scene ${outcome === "hail" ? "is-hail" : ""}`}>
      <div className="pixel-sky" />
      <div className="pixel-crowd" />
      <div className="pixel-field" />
      <div className="pixel-yard-lines" />

      <div className="pixel-player qb">QB</div>
      <div className="pixel-player wr">WR</div>
      <div className="pixel-ball" style={{ left: ballLeft }} />

      {showConfetti && (
        <>
          <div className="confetti c1" />
          <div className="confetti c2" />
          <div className="confetti c3" />
          <div className="confetti c4" />
          <div className="confetti c5" />
          <div className="confetti c6" />
        </>
      )}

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

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [quarter, setQuarter] = useState(1);
  const [clock, setClock] = useState(QUARTER_SECONDS);
  const [loadedState, setLoadedState] = useState(false);

  const parsed = parseUiAmount(stake);
  const canPlay = !disabled && !parsed.error && parsed.raw !== null && parsed.raw > 0n;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setLoadedState(true);
        return;
      }
      const saved = JSON.parse(raw) as Partial<GameState>;
      if (typeof saved.score === "number") setScore(saved.score);
      if (typeof saved.streak === "number") setStreak(saved.streak);
      if (typeof saved.quarter === "number") setQuarter(saved.quarter);
      if (typeof saved.clock === "number") setClock(saved.clock);
    } catch {
      // ignore malformed storage
    } finally {
      setLoadedState(true);
    }
  }, []);

  useEffect(() => {
    if (!loadedState) return;
    const toStore: GameState = { score, streak, quarter, clock };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  }, [score, streak, quarter, clock, loadedState]);

  const resetGame = () => {
    setScore(0);
    setStreak(0);
    setQuarter(1);
    setClock(QUARTER_SECONDS);
    setOutcome("idle");
    setResultText("Game reset. Pick a play and launch it.");
    window.localStorage.removeItem(STORAGE_KEY);
  };

  const advanceClock = () => {
    const drain = 20 + Math.floor(Math.random() * 26); // 20-45 sec
    const next = clock - drain;
    if (next >= 0) {
      setClock(next);
      return;
    }

    if (quarter < 4) {
      setQuarter((q) => q + 1);
      setClock(QUARTER_SECONDS);
    } else {
      setClock(0);
    }
  };

  const runPlay = async () => {
    if (!canPlay) return;

    setOutcome("windup");
    setResultText("QB drops back…");

    const chainTier: "short" | "deep" = call === "short" ? "short" : "deep";
    void onPlay(chainTier, parsed.raw);

    window.setTimeout(() => {
      const didCatch = Math.random() < CATCH_RATE[call];
      advanceClock();

      if (call === "hail" && didCatch) {
        setOutcome("hail");
        setResultText("🌟 HAIL MARY COMPLETE! TOUCHDOWN! 🎆");
        setScore((s) => s + 3);
        setStreak((s) => s + 1);
        return;
      }

      if (didCatch) {
        setOutcome("caught");
        setResultText("✅ PASS CAUGHT");
        setScore((s) => s + 1);
        setStreak((s) => s + 1);
      } else {
        setOutcome("missed");
        setResultText("❌ PASS MISSED");
        setStreak(0);
      }
    }, 900);
  };

  return (
    <section className="card">
      <h2>Play (Instant)</h2>
      <p className="muted">Main Pot: {fromRaw(mainPotRaw)} HAIL</p>

      <div className="hud-grid" style={{ marginTop: 12 }}>
        <div className="hud-item"><span className="muted">Score</span><strong>{score}</strong></div>
        <div className="hud-item"><span className="muted">Streak</span><strong>{streak}</strong></div>
        <div className="hud-item"><span className="muted">Quarter</span><strong>Q{quarter}</strong></div>
        <div className="hud-item"><span className="muted">Clock</span><strong>{formatClock(clock)}</strong></div>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <button className={call === "short" ? "active-call" : ""} onClick={() => setCall("short")}>SHORT</button>
        <button className={call === "deep" ? "active-call" : ""} onClick={() => setCall("deep")}>DEEP</button>
        <button className={call === "hail" ? "active-call" : ""} onClick={() => setCall("hail")}>HAIL MARY</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <input value={stake} onChange={(e) => setStake(e.target.value)} placeholder="1.0" />
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <button disabled={!canPlay || (quarter === 4 && clock === 0)} onClick={runPlay}>Run Play</button>
        <button onClick={resetGame}>Reset Game</button>
      </div>

      <div style={{ marginTop: 12 }}>
        <PixelPlay outcome={outcome} />
      </div>
      <p className="muted" style={{ marginTop: 8 }}>{resultText}</p>
      {quarter === 4 && clock === 0 && <p className="muted">🏁 End of regulation. Hit Reset Game for a new run.</p>}
      {!loadedState && <p className="muted">Loading saved game…</p>}

      {parsed.error && <p className="muted">{parsed.error}</p>}
      {playState?.status === "submitting" && <p className="muted">Submitting…</p>}
      {playState?.status === "pending_vrf" && <p className="muted">VRF pending…</p>}
      {playState?.status === "error" && <p className="muted">Error: {playState.error}</p>}
    </section>
  );
}
