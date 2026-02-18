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

type WeeklyState = {
  weekKey: string;
  plays: number;
  catches: number;
  hailAttempts: number;
  hailCompletions: number;
  bestStreak: number;
  totalScore: number;
};

type RecordState = {
  bestStreakEver: number;
  mostHailMarysWeek: number;
  highestWeeklyScore: number;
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

function getISOWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function blankWeeklyState(): WeeklyState {
  return {
    weekKey: getISOWeekKey(),
    plays: 0,
    catches: 0,
    hailAttempts: 0,
    hailCompletions: 0,
    bestStreak: 0,
    totalScore: 0,
  };
}

function blankRecordState(): RecordState {
  return {
    bestStreakEver: 0,
    mostHailMarysWeek: 0,
    highestWeeklyScore: 0,
  };
}

function getCommentary(call: PlayCall, outcome: Outcome, streak: number) {
  if (outcome === "hail") {
    return {
      headline: "UNBELIEVABLE! HAIL MARY TOUCHDOWN!",
      subline: "He brought it down in traffic. Stadium in chaos.",
    };
  }
  if (outcome === "caught") {
    if (call === "deep") {
      return {
        headline: "Threaded the needle on a deep shot!",
        subline: streak >= 3 ? "This offense is on fire." : "Perfect timing between QB and WR.",
      };
    }
    return {
      headline: "Quick strike — pass complete.",
      subline: streak >= 3 ? "They can’t miss right now." : "Move the chains, keep the drive alive.",
    };
  }
  if (outcome === "missed") {
    if (call === "hail") {
      return {
        headline: "He took a moonshot… incomplete.",
        subline: "Huge risk. No reward this time.",
      };
    }
    return {
      headline: "Just off the mark — incomplete.",
      subline: "Defense breathes a sigh of relief.",
    };
  }

  return {
    headline: "QB drops back…",
    subline: "Reading the defense.",
  };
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

  const [crowdLevel, setCrowdLevel] = useState(30);
  const [headline, setHeadline] = useState("Retro Broadcast ready.");
  const [subline, setSubline] = useState("Call the first play.");

  const [weekly, setWeekly] = useState<WeeklyState>(blankWeeklyState());
  const [records, setRecords] = useState<RecordState>(blankRecordState());
  const [loadedState, setLoadedState] = useState(false);

  const parsed = parseUiAmount(stake);
  const canPlay = !disabled && !parsed.error && parsed.raw !== null && parsed.raw > 0n;

  const catchRate = weekly.plays > 0 ? Math.round((weekly.catches / weekly.plays) * 100) : 0;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setLoadedState(true);
        return;
      }

      const saved = JSON.parse(raw) as {
        game?: Partial<GameState>;
        weekly?: Partial<WeeklyState>;
        records?: Partial<RecordState>;
      };

      if (saved.game) {
        if (typeof saved.game.score === "number") setScore(saved.game.score);
        if (typeof saved.game.streak === "number") setStreak(saved.game.streak);
        if (typeof saved.game.quarter === "number") setQuarter(saved.game.quarter);
        if (typeof saved.game.clock === "number") setClock(saved.game.clock);
      }

      const currentWeekKey = getISOWeekKey();
      if (saved.weekly && saved.weekly.weekKey === currentWeekKey) {
        setWeekly({ ...blankWeeklyState(), ...saved.weekly });
      } else {
        setWeekly(blankWeeklyState());
      }

      if (saved.records) {
        setRecords({ ...blankRecordState(), ...saved.records });
      }
    } catch {
      // ignore malformed storage
    } finally {
      setLoadedState(true);
    }
  }, []);

  useEffect(() => {
    if (!loadedState) return;

    const maybeResetWeek = weekly.weekKey !== getISOWeekKey();
    if (maybeResetWeek) {
      const nextRecords: RecordState = {
        bestStreakEver: Math.max(records.bestStreakEver, weekly.bestStreak),
        mostHailMarysWeek: Math.max(records.mostHailMarysWeek, weekly.hailCompletions),
        highestWeeklyScore: Math.max(records.highestWeeklyScore, weekly.totalScore),
      };
      setRecords(nextRecords);
      setWeekly(blankWeeklyState());
      return;
    }

    const payload = {
      game: { score, streak, quarter, clock },
      weekly,
      records,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [score, streak, quarter, clock, weekly, records, loadedState]);

  const resetGame = () => {
    setScore(0);
    setStreak(0);
    setQuarter(1);
    setClock(QUARTER_SECONDS);
    setCrowdLevel(30);
    setOutcome("idle");
    setHeadline("Retro Broadcast ready.");
    setSubline("Call the first play.");
    setResultText("Game reset. Pick a play and launch it.");

    const newWeekly = blankWeeklyState();
    const newRecords = {
      bestStreakEver: Math.max(records.bestStreakEver, weekly.bestStreak),
      mostHailMarysWeek: Math.max(records.mostHailMarysWeek, weekly.hailCompletions),
      highestWeeklyScore: Math.max(records.highestWeeklyScore, weekly.totalScore),
    };
    setWeekly(newWeekly);
    setRecords(newRecords);

    const payload = {
      game: { score: 0, streak: 0, quarter: 1, clock: QUARTER_SECONDS },
      weekly: newWeekly,
      records: newRecords,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  };

  const advanceClock = () => {
    const drain = 20 + Math.floor(Math.random() * 26);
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
    setHeadline("Ball is snapped. He scans left.");
    setSubline(call === "hail" ? "Looking for the home-run ball." : "Timing route developing.");

    const chainTier: "short" | "deep" = call === "short" ? "short" : "deep";
    void onPlay(chainTier, parsed.raw);

    window.setTimeout(() => {
      const didCatch = Math.random() < CATCH_RATE[call];
      advanceClock();

      setWeekly((w) => {
        const next = { ...w };
        next.plays += 1;
        if (call === "hail") next.hailAttempts += 1;

        if (call === "hail" && didCatch) {
          next.hailCompletions += 1;
          next.catches += 1;
          next.totalScore += 3;
          next.bestStreak = Math.max(next.bestStreak, streak + 1);
          return next;
        }

        if (didCatch) {
          next.catches += 1;
          next.totalScore += 1;
          next.bestStreak = Math.max(next.bestStreak, streak + 1);
        }
        return next;
      });

      if (call === "hail" && didCatch) {
        setOutcome("hail");
        setResultText("🌟 HAIL MARY COMPLETE! TOUCHDOWN! 🎆");
        setScore((s) => s + 3);
        setStreak((s) => s + 1);
        setCrowdLevel((c) => Math.min(100, c + 32));
        const c = getCommentary(call, "hail", streak + 1);
        setHeadline(c.headline);
        setSubline(c.subline);
        return;
      }

      if (didCatch) {
        setOutcome("caught");
        setResultText("✅ PASS CAUGHT");
        setScore((s) => s + 1);
        setStreak((s) => s + 1);
        setCrowdLevel((c) => Math.min(100, c + (call === "deep" ? 18 : 10)));
        const c = getCommentary(call, "caught", streak + 1);
        setHeadline(c.headline);
        setSubline(c.subline);
      } else {
        setOutcome("missed");
        setResultText("❌ PASS MISSED");
        setStreak(0);
        setCrowdLevel((c) => Math.max(5, c - (call === "hail" ? 18 : 12)));
        const c = getCommentary(call, "missed", 0);
        setHeadline(c.headline);
        setSubline(c.subline);
      }
    }, 900);
  };

  return (
    <section className="card">
      <h2>Play (Instant)</h2>
      <p className="muted">Main Pot: {fromRaw(mainPotRaw)} HAIL</p>

      <div className="broadcast" style={{ marginTop: 12 }}>
        <div className="broadcast-title">📺 RETRO BROADCAST</div>
        <div className="broadcast-headline">{headline}</div>
        <div className="broadcast-subline muted">{subline}</div>
        <div className="noise-wrap" style={{ marginTop: 8 }}>
          <span className="muted">Crowd</span>
          <div className="noise-meter"><div className="noise-fill" style={{ width: `${crowdLevel}%` }} /></div>
          <strong>{crowdLevel}</strong>
        </div>
      </div>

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

      <div className="leaderboard-grid" style={{ marginTop: 12 }}>
        <div className="hud-item">
          <span className="muted">Week</span>
          <strong>{weekly.weekKey}</strong>
          <span className="muted">Plays {weekly.plays} · Catch {catchRate}%</span>
          <span className="muted">Hail {weekly.hailCompletions}/{weekly.hailAttempts}</span>
        </div>
        <div className="hud-item">
          <span className="muted">Weekly Best</span>
          <strong>Streak {weekly.bestStreak}</strong>
          <span className="muted">Score {weekly.totalScore}</span>
        </div>
        <div className="hud-item">
          <span className="muted">All-Time Records</span>
          <span className="muted">Best Streak: {records.bestStreakEver}</span>
          <span className="muted">Most Hail Marys (week): {records.mostHailMarysWeek}</span>
          <span className="muted">Highest Weekly Score: {records.highestWeeklyScore}</span>
        </div>
      </div>

      {!loadedState && <p className="muted">Loading saved game…</p>}
      {parsed.error && <p className="muted">{parsed.error}</p>}
      {playState?.status === "submitting" && <p className="muted">Submitting…</p>}
      {playState?.status === "pending_vrf" && <p className="muted">VRF pending…</p>}
      {playState?.status === "error" && <p className="muted">Error: {playState.error}</p>}
    </section>
  );
}
