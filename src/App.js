import React, { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const COLORS = [
  { name: "Red", hex: "#ef4444" },
  { name: "Blue", hex: "#3b82f6" },
  { name: "Green", hex: "#22c55e" },
  { name: "Yellow", hex: "#eab308" },
  { name: "Purple", hex: "#a855f7" },
];

const TRAP_INFO = {
  honest: { label: "Honest Round", description: "A normal round with no deception." },
  stroop: { label: "Stroop Trap", description: "The button words lie. Follow the instruction, not the label." },
  swap: { label: "Swap Trap", description: "Two buttons swap places mid-round." },
  fakePopup: { label: "Fake Popup", description: "A fake warning tries to steal your click." },
  reverse: { label: "Reverse Trap", description: "The rule flips halfway through the round." },
  size: { label: "Size Trap", description: "A larger button tries to trick your instincts." },
};

const PHASES = [
  { name: "Trust", minRound: 1, maxRound: 4, description: "The interface behaves normally so you start to trust it." },
  { name: "Confusion", minRound: 5, maxRound: 8, description: "Labels and layout begin to conflict." },
  { name: "Panic", minRound: 9, maxRound: 12, description: "Timers shrink and fake cues raise the pressure." },
  { name: "Betrayal", minRound: 13, maxRound: 16, description: "The game starts weaponizing your learned habits." },
];

const TOTAL_ROUNDS = 16;

const initialStats = {
  totalRoundsPlayed: 0,
  correct: 0,
  wrong: 0,
  missed: 0,
  timeouts: 0,
  totalReactionMs: 0,
  fastestMs: null,
  slowestMs: null,
  trapSeen: {},
  trapFailed: {},
  misclicksOnPopup: 0,
  bestStreak: 0,
  roundHistory: [],
};

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function getPhase(round) {
  return PHASES.find((phase) => round >= phase.minRound && round <= phase.maxRound) || PHASES[0];
}

function getRoundTime(round) {
  return clamp(3400 - (round - 1) * 120, 1100, 3400);
}

function pickTrap(round) {
  if (round <= 2) return "honest";
  const pool = [];
  if (round <= 4) pool.push("honest", "stroop", "size");
  else if (round <= 8) pool.push("stroop", "swap", "size", "honest");
  else if (round <= 12) pool.push("stroop", "swap", "fakePopup", "size");
  else pool.push("stroop", "swap", "fakePopup", "reverse", "size");
  return pool[Math.floor(Math.random() * pool.length)];
}

function buildButtons(trapType) {
  const buttonBase = shuffle(COLORS).slice(0, 4).map((color, index) => ({
    id: `${color.name}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    realColorName: color.name,
    bg: color.hex,
    label: color.name,
    size: "normal",
  }));

  let instruction = "";
  let subInstruction = "";
  let correctId = buttonBase[0].id;
  let fakePopup = false;
  let reverseAt = null;
  let swapAt = null;
  let reverseTargetId = null;

  if (trapType === "honest") {
    const target = buttonBase[Math.floor(Math.random() * buttonBase.length)];
    instruction = `Click ${target.realColorName}`;
    subInstruction = "Trust your eyes. For now.";
    correctId = target.id;
  }

  if (trapType === "size") {
    const target = buttonBase[Math.floor(Math.random() * buttonBase.length)];
    const decoy = buttonBase.find((b) => b.id !== target.id) || buttonBase[0];
    instruction = `Click ${target.realColorName}`;
    subInstruction = "One button is larger. Ignore that instinct.";
    correctId = target.id;
    decoy.size = "large";
  }

  if (trapType === "stroop") {
    const target = buttonBase[Math.floor(Math.random() * buttonBase.length)];
    instruction = `Click ${target.realColorName}`;
    subInstruction = "Follow the instruction, not the word on the button.";
    correctId = target.id;
    const shiftedNames = shuffle(buttonBase.map((b) => b.realColorName));
    buttonBase.forEach((button, idx) => {
      button.label = shiftedNames[idx];
    });
    if (buttonBase.every((button) => button.label === button.realColorName)) {
      [buttonBase[0].label, buttonBase[1].label] = [buttonBase[1].label, buttonBase[0].label];
    }
  }

  if (trapType === "swap") {
    const target = buttonBase[Math.floor(Math.random() * buttonBase.length)];
    instruction = `Click ${target.realColorName}`;
    subInstruction = "The buttons may swap places. Commit carefully.";
    correctId = target.id;
    swapAt = 950;
  }

  if (trapType === "fakePopup") {
    const target = buttonBase[Math.floor(Math.random() * buttonBase.length)];
    instruction = `Click ${target.realColorName}`;
    subInstruction = "Ignore fake warnings. They are bait.";
    correctId = target.id;
    fakePopup = true;
  }

  if (trapType === "reverse") {
    const original = buttonBase[Math.floor(Math.random() * buttonBase.length)];
    const newTarget = buttonBase.find((b) => b.id !== original.id) || buttonBase[1];
    instruction = `DO NOT click ${original.realColorName}`;
    subInstruction = "Halfway through, the rule flips.";
    correctId = original.id;
    reverseAt = 1050;
    reverseTargetId = newTarget.id;
  }

  return { buttons: buttonBase, instruction, subInstruction, correctId, fakePopup, reverseAt, swapAt, reverseTargetId };
}

async function getNasaBackground() {
  for (let i = 0; i < 25; i++) {
    const randomDaysBack = Math.floor(Math.random() * 5000);
    const date = new Date();
    date.setDate(date.getDate() - randomDaysBack);
    const formattedDate = date.toISOString().split("T")[0];

    const response = await fetch(`https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY&date=${formattedDate}`);
    const data = await response.json();

    if (data.media_type === "image") {
      return {
        url: data.hdurl || data.url,
        title: data.title || "NASA astronomy image",
        date: data.date || formattedDate,
      };
    }
  }
  return null;
}

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}

function StatCard({ label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

function ResultRow({ label, value, max }) {
  const percent = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="result-row">
      <div className="result-row-top">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="result-bar">
        <div className="result-bar-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function MiniBarChart({ title, items }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="profile-card" style={{ marginTop: 20 }}>
      <div className="profile-title">{title}</div>
      <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
        {items.map((item) => (
          <div key={item.label} style={{ display: "grid", gridTemplateColumns: "130px 1fr 40px", gap: 12, alignItems: "center" }}>
            <div className="mini-label">{item.label}</div>
            <div className="result-bar">
              <div className="result-bar-fill" style={{ width: `${(item.value / max) * 100}%` }} />
            </div>
            <div style={{ fontWeight: 800, textAlign: "right" }}>{item.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReactionLineChart({ title, points }) {
  const values = points.map((p) => p.reactionMs).filter((n) => typeof n === "number");

  if (values.length === 0) {
    return (
      <div className="profile-card" style={{ marginTop: 20 }}>
        <div className="profile-title">{title}</div>
        <p className="profile-text">No correct reaction times were recorded.</p>
      </div>
    );
  }

  const width = 560;
  const height = 180;
  const padding = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);

  const plotted = points
    .filter((p) => typeof p.reactionMs === "number")
    .map((p, idx, arr) => {
      const x = arr.length === 1 ? width / 2 : padding + (idx / (arr.length - 1)) * (width - padding * 2);
      const y = height - padding - ((p.reactionMs - min) / range) * (height - padding * 2);
      return { x, y, ...p };
    });

  const path = plotted.map((point, idx) => `${idx === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");

  return (
    <div className="profile-card" style={{ marginTop: 20 }}>
      <div className="profile-title">{title}</div>
      <p className="profile-text" style={{ marginBottom: 12 }}>
        Lower points mean faster reactions. This shows how speed changed during the experiment.
      </p>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: "auto" }}>
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="rgba(255,255,255,0.18)" />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="rgba(255,255,255,0.18)" />
        <path d={path} fill="none" stroke="#67e8f9" strokeWidth="4" strokeLinecap="round" />
        {plotted.map((point) => (
          <circle key={`${point.round}-${point.reactionMs}`} cx={point.x} cy={point.y} r="5" fill="#ffffff" />
        ))}
      </svg>
      <div className="results-mini-grid">
        <div className="mini-profile-card">
          <div className="mini-label">Fastest</div>
          <div className="mini-profile-value">{min} ms</div>
        </div>
        <div className="mini-profile-card">
          <div className="mini-label">Slowest</div>
          <div className="mini-profile-value">{max} ms</div>
        </div>
      </div>
    </div>
  );
}

function HistoryList({ history }) {
  if (!history.length) {
    return (
      <div className="profile-card" style={{ marginTop: 20 }}>
        <div className="profile-title">Player history</div>
        <p className="profile-text">No saved runs yet. Finish a game to store your first result.</p>
      </div>
    );
  }

  return (
    <div className="profile-card" style={{ marginTop: 20 }}>
      <div className="profile-title">Recent player history</div>
      <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
        {history.slice(0, 5).map((run) => (
          <div className="mini-profile-card" key={run.id}>
            <div className="mini-label">
              {run.playerName} • {run.date}
            </div>
            <div className="mini-profile-value">{run.score} pts</div>
            <div className="profile-text">
              Accuracy: {run.accuracy}% • Avg reaction: {run.avgReaction || "—"} ms
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState("menu");
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [showInstructions, setShowInstructions] = useState(false);
  const [roundData, setRoundData] = useState(null);
  const [buttons, setButtons] = useState([]);
  const [displayInstruction, setDisplayInstruction] = useState("");
  const [displaySubInstruction, setDisplaySubInstruction] = useState("");
  const [correctId, setCorrectId] = useState(null);
  const [timeLeft, setTimeLeft] = useState(getRoundTime(1));
  const [roundStartedAt, setRoundStartedAt] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [stats, setStats] = useState(initialStats);
  const [popupVisible, setPopupVisible] = useState(false);
  const [popupOffset, setPopupOffset] = useState({ x: 0, y: 0 });
  const [phaseFlash, setPhaseFlash] = useState(false);
  const [roundLocked, setRoundLocked] = useState(false);

  const [playerName, setPlayerName] = useState(() => localStorage.getItem("dontClickPlayerName") || "");
  const [runHistory, setRunHistory] = useState(() => readStorage("dontClickRunHistory", []));
  const [spaceBackground, setSpaceBackground] = useState(() => localStorage.getItem("spaceBackground") || "");
  const [spaceTitle, setSpaceTitle] = useState(() => localStorage.getItem("spaceTitle") || "Default cosmic mode");
  const [isLoadingSpace, setIsLoadingSpace] = useState(false);
  const [spaceError, setSpaceError] = useState("");

  const timerRef = useRef(null);
  const countdownRef = useRef(null);
  const swapTimerRef = useRef(null);
  const popupTimerRef = useRef(null);
  const reverseTimerRef = useRef(null);
  const timeoutLockRef = useRef(false);
  const resultsSavedRef = useRef(false);

  const phase = useMemo(() => getPhase(round), [round]);

  function cleanupTimers() {
    clearTimeout(timerRef.current);
    clearInterval(countdownRef.current);
    clearTimeout(swapTimerRef.current);
    clearTimeout(popupTimerRef.current);
    clearTimeout(reverseTimerRef.current);
  }

  useEffect(() => {
    return () => cleanupTimers();
  }, []);

  useEffect(() => {
    if (screen === "game") setupRound(round);
  }, [screen, round]);

  useEffect(() => {
    if (screen !== "results" || resultsSavedRef.current || stats.totalRoundsPlayed === 0) return;

    resultsSavedRef.current = true;
    const accuracy = Math.round((stats.correct / Math.max(1, stats.totalRoundsPlayed)) * 100);
    const avgReaction = stats.correct > 0 ? Math.round(stats.totalReactionMs / stats.correct) : null;

    const newRun = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      playerName: playerName.trim() || "Anonymous",
      score,
      accuracy,
      avgReaction,
      date: new Date().toLocaleString(),
    };

    const updatedHistory = [newRun, ...runHistory].slice(0, 8);
    setRunHistory(updatedHistory);
    saveStorage("dontClickRunHistory", updatedHistory);
  }, [screen, stats, score, playerName, runHistory]);

  async function changeSpaceBackground() {
    setIsLoadingSpace(true);
    setSpaceError("");

    try {
      const image = await getNasaBackground();
      if (!image) {
        setSpaceError("NASA could not find an image this time. Click Change stars again.");
        return;
      }

      setSpaceBackground(image.url);
      setSpaceTitle(`${image.title} • ${image.date}`);
      localStorage.setItem("spaceBackground", image.url);
      localStorage.setItem("spaceTitle", `${image.title} • ${image.date}`);
    } catch (error) {
      console.error("NASA background failed:", error);
      setSpaceError("NASA image failed to load. Try again.");
    } finally {
      setIsLoadingSpace(false);
    }
  }

  function beginGame() {
    cleanupTimers();
    timeoutLockRef.current = false;
    localStorage.setItem("dontClickPlayerName", playerName.trim() || "Anonymous");
    resultsSavedRef.current = false;
    setScreen("game");
    setRound(1);
    setScore(0);
    setStreak(0);
    setStats(initialStats);
    setFeedback(null);
    setPhaseFlash(true);
    setTimeout(() => setPhaseFlash(false), 700);
  }

  function setupRound(nextRound) {
    cleanupTimers();
    timeoutLockRef.current = false;

    const trapType = pickTrap(nextRound);
    const data = buildButtons(trapType);
    const roundTime = getRoundTime(nextRound);
    const startedAt = Date.now();

    setRoundData({ trapType, ...data, roundTime });
    setButtons(data.buttons);
    setDisplayInstruction(data.instruction);
    setDisplaySubInstruction(data.subInstruction);
    setCorrectId(data.correctId);
    setPopupVisible(false);
    setPopupOffset({ x: 0, y: 0 });
    setRoundLocked(false);
    setFeedback(null);
    setTimeLeft(roundTime);
    setRoundStartedAt(startedAt);

    setStats((prev) => ({
      ...prev,
      trapSeen: {
        ...prev.trapSeen,
        [trapType]: (prev.trapSeen[trapType] || 0) + 1,
      },
    }));

    if (data.swapAt) {
      swapTimerRef.current = setTimeout(() => {
        setButtons((prev) => {
          const next = [...prev];
          if (next.length >= 2) [next[0], next[1]] = [next[1], next[0]];
          return next;
        });
      }, data.swapAt);
    }

    if (data.fakePopup) {
      popupTimerRef.current = setTimeout(() => {
        setPopupVisible(true);
        setPopupOffset({
          x: Math.floor(Math.random() * 80) - 40,
          y: Math.floor(Math.random() * 50) - 25,
        });
      }, 850);
    }

    if (data.reverseAt && data.reverseTargetId) {
      reverseTimerRef.current = setTimeout(() => {
        const reversedTarget = data.buttons.find((b) => b.id === data.reverseTargetId);
        setDisplayInstruction(`Actually click ${reversedTarget?.realColorName || "the other one"}`);
        setDisplaySubInstruction("The rule changed. Your first instinct is wrong now.");
        setCorrectId(data.reverseTargetId);
      }, data.reverseAt);
    }

    countdownRef.current = setInterval(() => {
      const remaining = Math.max(0, roundTime - (Date.now() - startedAt));
      setTimeLeft(remaining);
    }, 50);

    timerRef.current = setTimeout(() => {
      if (timeoutLockRef.current) return;

      timeoutLockRef.current = true;
      clearInterval(countdownRef.current);
      setTimeLeft(0);
      setRoundLocked(true);
      setStreak(0);

      setStats((prev) => ({
        ...prev,
        totalRoundsPlayed: prev.totalRoundsPlayed + 1,
        missed: prev.missed + 1,
        timeouts: prev.timeouts + 1,
        trapFailed: {
          ...prev.trapFailed,
          [trapType]: (prev.trapFailed[trapType] || 0) + 1,
        },
        roundHistory: [
          ...prev.roundHistory,
          {
            round: nextRound,
            trapType,
            result: "Missed",
            reactionMs: null,
          },
        ],
      }));

      setFeedback({
        kind: "timeout",
        title: "Missed question",
        body: "Time ran out. This round was counted as missed.",
      });

      setTimeout(() => {
        cleanupTimers();
        if (nextRound >= TOTAL_ROUNDS) {
          setScreen("results");
        } else {
          setRound(nextRound + 1);
        }
      }, 450);
    }, roundTime);
  }

  function moveToNextRound() {
    cleanupTimers();

    if (round >= TOTAL_ROUNDS) {
      setScreen("results");
      return;
    }

    const nextRound = round + 1;
    if (getPhase(nextRound).name !== getPhase(round).name) {
      setPhaseFlash(true);
      setTimeout(() => setPhaseFlash(false), 800);
    }

    setRound(nextRound);
  }

  function finishRound(isCorrect, reason = "click") {
    if (roundLocked || !roundData || timeoutLockRef.current) return;

    timeoutLockRef.current = true;
    setRoundLocked(true);
    cleanupTimers();

    const reactionMs = roundStartedAt ? Date.now() - roundStartedAt : roundData.roundTime;
    const trapType = roundData.trapType;

    setStats((prev) => ({
      ...prev,
      totalRoundsPlayed: prev.totalRoundsPlayed + 1,
      correct: prev.correct + (isCorrect ? 1 : 0),
      wrong: prev.wrong + (!isCorrect ? 1 : 0),
      totalReactionMs: prev.totalReactionMs + (isCorrect ? reactionMs : 0),
      fastestMs: isCorrect && (prev.fastestMs === null || reactionMs < prev.fastestMs) ? reactionMs : prev.fastestMs,
      slowestMs: isCorrect && (prev.slowestMs === null || reactionMs > prev.slowestMs) ? reactionMs : prev.slowestMs,
      bestStreak: Math.max(prev.bestStreak, isCorrect ? streak + 1 : prev.bestStreak),
      trapFailed: !isCorrect
        ? {
            ...prev.trapFailed,
            [trapType]: (prev.trapFailed[trapType] || 0) + 1,
          }
        : prev.trapFailed,
      roundHistory: [
        ...prev.roundHistory,
        {
          round,
          trapType,
          result: isCorrect ? "Correct" : "Wrong",
          reactionMs: isCorrect ? reactionMs : null,
        },
      ],
    }));

    if (isCorrect) {
      const gained = Math.max(70, Math.round(240 + timeLeft / 10 + streak * 12));
      setScore((prev) => prev + gained);
      setStreak((prev) => prev + 1);
      setFeedback({ kind: "correct", title: "Correct", body: `+${gained} points in ${reactionMs} ms` });
    } else {
      setStreak(0);
      setFeedback({
        kind: "wrong",
        title: "Trap triggered",
        body: `You fell for ${TRAP_INFO[trapType].label}.`,
      });
    }

    setTimeout(() => moveToNextRound(), 1050);
  }

  function handleButtonClick(button) {
    if (roundLocked || !roundData || timeLeft <= 0) return;
    finishRound(button.id === correctId);
  }

  function handlePopupClick() {
    if (roundLocked || timeLeft <= 0) return;
    setStats((prev) => ({ ...prev, misclicksOnPopup: prev.misclicksOnPopup + 1 }));
    finishRound(false, "popup");
  }

  function resetToMenu() {
    cleanupTimers();
    setScreen("menu");
    setShowInstructions(false);
  }

  const avgReaction = stats.correct > 0 ? Math.round(stats.totalReactionMs / stats.correct) : null;
  const accuracy = Math.round((stats.correct / Math.max(1, stats.totalRoundsPlayed)) * 100);
  const mostSeenTrap = Object.entries(stats.trapSeen).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const mostFailedTrap = Object.entries(stats.trapFailed).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  const susceptibilityText = (() => {
    if (!mostFailedTrap) return "You stayed unusually composed. Suspicious.";
    if (mostFailedTrap === "stroop") return "You are most vulnerable to conflicting language and color cues.";
    if (mostFailedTrap === "swap") return "You trust spatial memory too early under pressure.";
    if (mostFailedTrap === "fakePopup") return "Urgent warnings hijack your attention more than they should.";
    if (mostFailedTrap === "reverse") return "Once you learn a rule, you cling to it a little too hard.";
    if (mostFailedTrap === "size") return "You instinctively trust larger visual elements.";
    return "You respond strongly to deceptive interface patterns.";
  })();

  const shellStyle = spaceBackground
    ? {
        backgroundImage: `linear-gradient(rgba(2, 6, 23, 0.78), rgba(2, 6, 23, 0.92)), url(${spaceBackground})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }
    : {};

  return (
    <div className="app-shell" style={shellStyle}>
      <div className="background-glow" />

      <div className="app-frame">
        <header className="topbar">
          <div>
            <div className="eyebrow">Deceptive Interface Experiment</div>
            <h1 className="brand-title">Don&apos;t Click It</h1>
            <div className="profile-text" style={{ fontSize: 13 }}>Background: {spaceTitle}</div>
            {spaceError && <div className="profile-text" style={{ color: "#fda4af", fontSize: 13 }}>{spaceError}</div>}
          </div>

          <div className="button-row">
            <button className="ghost-button" onClick={changeSpaceBackground}>
              {isLoadingSpace ? "Finding stars..." : "Change stars"}
            </button>
            <button className="ghost-button" onClick={() => setShowInstructions(true)}>How it works</button>
          </div>
        </header>

        {showInstructions && (
          <div className="modal-overlay" onClick={() => setShowInstructions(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h2>How to survive</h2>
              <p>Each round gives you an instruction. Your job is to click the correct target before time runs out.</p>
              <p>The problem: the interface lies. Labels can mislead, buttons can move, fake popups can appear, and rules can change mid-round.</p>
              <div className="trap-grid">
                {Object.entries(TRAP_INFO).map(([key, value]) => (
                  <div className="trap-card" key={key}>
                    <div className="trap-card-title">{value.label}</div>
                    <div className="trap-card-text">{value.description}</div>
                  </div>
                ))}
              </div>
              <button className="primary-button" onClick={() => setShowInstructions(false)}>Got it</button>
            </div>
          </div>
        )}

        {screen === "menu" && (
          <div className="menu-layout">
            <section className="hero-card">
              <div className="pill">Psychology + chaos + reaction speed</div>
              <h2 className="hero-title">A reaction game about deceptive interfaces and bad instincts.</h2>
              <p className="hero-text">
                The game trains your brain to trust the screen, then starts breaking that trust. Survive 16 escalating rounds of misleading buttons, fake warnings, swapped targets, visual conflict, and panic-inducing reversals. The goal is to click on the color the task tells you to, however you can't be too quick or you may fall for another trap!
              </p>

              <div className="profile-card" style={{ marginBottom: 24 }}>
                <div className="profile-title">Player session</div>
                <p className="profile-text">Enter a name to save your score history locally on this computer.</p>
                <input
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Player name"
                  style={{
                    width: "100%",
                    padding: "14px 16px",
                    borderRadius: 16,
                    border: "1px solid rgba(255,255,255,0.14)",
                    background: "rgba(2,6,23,0.55)",
                    color: "white",
                    font: "inherit",
                    marginTop: 8,
                  }}
                />
              </div>

              <div className="feature-grid">
                <div className="feature-card">
                  <div className="feature-title">Adaptive rounds</div>
                  <div className="feature-text">The traps evolve as pressure increases.</div>
                </div>
                <div className="feature-card">
                  <div className="feature-title">NASA background API</div>
                  <div className="feature-text">Click Change stars to load a real astronomy image.</div>
                </div>
                <div className="feature-card">
                  <div className="feature-title">Data report</div>
                  <div className="feature-text">Graphs show accuracy, trap failures, and reaction speed.</div>
                </div>
              </div>

              <div className="button-row">
                <button className="primary-button" onClick={beginGame}>Start experiment</button>
                <button className="ghost-button" onClick={() => setShowInstructions(true)}>View trap types</button>
              </div>

              <HistoryList history={runHistory} />
            </section>

            <aside className="side-card">
              <div className="side-heading">Experimental phases</div>
              <div className="phase-list">
                {PHASES.map((phaseItem) => (
                  <div className="phase-card" key={phaseItem.name}>
                    <div className="phase-card-top">
                      <span>{phaseItem.name}</span>
                      <span>Rounds {phaseItem.minRound}–{phaseItem.maxRound}</span>
                    </div>
                    <div className="phase-card-text">{phaseItem.description}</div>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}

        {screen === "game" && roundData && (
          <div className="game-layout">
            {phaseFlash && (
              <div className="phase-banner">
                <div className="phase-banner-label">Phase change</div>
                <div className="phase-banner-title">{phase.name}</div>
                <div className="phase-banner-text">{phase.description}</div>
              </div>
            )}

            <div className="game-grid">
              <section className="hud-card">
                <div className="hud-top">
                  <div>
                    <div className="mini-label">Round {round} / {TOTAL_ROUNDS}</div>
                    <div className="section-title">{phase.name}</div>
                  </div>
                  <div className="score-box">
                    <div className="mini-label">Score</div>
                    <div className="score-value">{score}</div>
                  </div>
                </div>

                <div className="instruction-card">
                  <div className="mini-label accent">Current instruction</div>
                  <div className="instruction-main">{displayInstruction}</div>
                  <div className="instruction-sub">{displaySubInstruction}</div>
                </div>

                <div className="timer-wrap">
                  <div className="timer-top">
                    <span>Time pressure</span>
                    <span>{(timeLeft / 1000).toFixed(2)}s</span>
                  </div>
                  <div className="timer-bar">
                    <div className="timer-fill" style={{ width: `${(timeLeft / roundData.roundTime) * 100}%` }} />
                  </div>
                </div>

                <div className="stats-row">
                  <div className="info-box">
                    <div className="mini-label">Streak</div>
                    <div className="info-value">{streak}</div>
                  </div>
                  <div className="info-box">
                    <div className="mini-label">Trap type</div>
                    <div className="info-value small">{TRAP_INFO[roundData.trapType].label}</div>
                  </div>
                </div>

                {feedback && (
                  <div className={`feedback-box ${feedback.kind === "correct" ? "success" : "danger"}`}>
                    <div className="feedback-title">{feedback.title}</div>
                    <div className="feedback-text">{feedback.body}</div>
                  </div>
                )}
              </section>

              <section className="field-card">
                <div className="field-top">
                  <span className="mini-label">Target field</span>
                  <span className="field-note">Do not trust the interface.</span>
                </div>

                <div className="button-field">
                  <div className="button-grid">
                    {buttons.map((button) => (
                      <button
                        key={button.id}
                        className={`target-button ${button.size === "large" ? "large" : ""}`}
                        style={{ background: `linear-gradient(135deg, ${button.bg}, rgba(15,23,42,0.88))` }}
                        onClick={() => handleButtonClick(button)}
                      >
                        <div className="target-label">Target</div>
                        <div className="target-main">{button.label}</div>
                        <div className="target-sub">Clickable</div>
                      </button>
                    ))}
                  </div>

                  {popupVisible && (
                    <div className="fake-popup" style={{ transform: `translate(${popupOffset.x}px, ${popupOffset.y}px)` }}>
                      <div className="fake-popup-title">Critical system warning</div>
                      <div className="fake-popup-text">Suspicious input behavior detected. Click confirm immediately to preserve your progress.</div>
                      <button className="popup-button" onClick={handlePopupClick}>Confirm</button>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {screen === "results" && (
          <div className="results-layout">
            <section className="results-main">
              <div className="eyebrow soft">Experiment complete</div>
              <h2 className="results-title">Your interface instincts have been evaluated.</h2>
              <p className="results-text">
                The app measured how you responded as trust was repeatedly broken through visual misdirection, urgency, and rule reversals.
              </p>

              <div className="results-stats-grid">
                <StatCard label="Final score" value={score} />
                <StatCard label="Accuracy" value={`${accuracy}%`} />
                <StatCard label="Average reaction" value={avgReaction ? `${avgReaction} ms` : "—"} />
                <StatCard label="Best streak" value={stats.bestStreak} />
              </div>

              <MiniBarChart
                title="Round Outcomes"
                items={[
                  { label: "Correct", value: stats.correct },
                  { label: "Wrong", value: stats.wrong },
                  { label: "Missed", value: stats.missed },
                  { label: "Popup Clicks", value: stats.misclicksOnPopup },
                ]}
              />

              <ReactionLineChart title="Reaction Speed Over Time" points={stats.roundHistory} />

              <MiniBarChart
                title="Trap Failures"
                items={Object.keys(TRAP_INFO).map((trapKey) => ({
                  label: TRAP_INFO[trapKey].label,
                  value: stats.trapFailed[trapKey] || 0,
                }))}
              />

              <MiniBarChart
                title="Trap Frequency"
                items={Object.keys(TRAP_INFO).map((trapKey) => ({
                  label: TRAP_INFO[trapKey].label,
                  value: stats.trapSeen[trapKey] || 0,
                }))}
              />

              <div className="profile-card">
                <div className="profile-title">Psychology profile</div>
                <div className="profile-text">{susceptibilityText}</div>
                <div className="profile-grid">
                  <div className="mini-profile-card">
                    <div className="mini-label">Most seen trap</div>
                    <div className="mini-profile-value">{mostSeenTrap ? TRAP_INFO[mostSeenTrap].label : "—"}</div>
                  </div>
                  <div className="mini-profile-card">
                    <div className="mini-label">Most failed trap</div>
                    <div className="mini-profile-value">{mostFailedTrap ? TRAP_INFO[mostFailedTrap].label : "None"}</div>
                  </div>
                </div>
              </div>
            </section>

            <aside className="results-side">
              <div className="side-heading">Performance breakdown</div>
              <ResultRow label="Correct rounds" value={stats.correct} max={TOTAL_ROUNDS} />
              <ResultRow label="Wrong clicks" value={stats.wrong} max={TOTAL_ROUNDS} />
              <ResultRow label="Missed questions" value={stats.missed} max={TOTAL_ROUNDS} />
              <ResultRow label="Popup misclicks" value={stats.misclicksOnPopup} max={Math.max(1, stats.trapSeen.fakePopup || 1)} />

              <div className="results-mini-grid">
                <div className="mini-profile-card">
                  <div className="mini-label">Fastest correct</div>
                  <div className="mini-profile-value">{stats.fastestMs ? `${stats.fastestMs} ms` : "—"}</div>
                </div>
                <div className="mini-profile-card">
                  <div className="mini-label">Slowest correct</div>
                  <div className="mini-profile-value">{stats.slowestMs ? `${stats.slowestMs} ms` : "—"}</div>
                </div>
              </div>

              <HistoryList history={runHistory} />

              <div className="button-row">
                <button className="primary-button" onClick={beginGame}>Play again</button>
                <button className="ghost-button" onClick={resetToMenu}>Back to menu</button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}