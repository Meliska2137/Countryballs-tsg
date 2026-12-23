import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CandyCane,
  CheckCircle2,
  Coins,
  Gift,
  HelpCircle,
  PackageOpen,
  Play,
  RefreshCw,
  Snowflake,
  Sparkles,
  Star,
  XCircle,
} from 'lucide-react';
import type { TradingCard } from '../data/cards';
import {
  CANDY_EXCHANGE_COIN_COST,
  CANDY_EXCHANGE_REWARD,
  CANDY_GAME_COOLDOWN_SEC,
  DAILY_REWARD_CANDY_CANES,
  DAILY_REWARD_COINS,
  MAX_CANDY_GAME_REWARD,
  XMAS_BOOSTER_PRICE,
  formatCoins,
} from '../data/economy';
import {
  playCandyCatch,
  playCoalThud,
  playCoinChime,
  playQuizWrong,
  playSoftClick,
} from '../utils/sound';

type EarnTab = 'catch' | 'quiz';
type CatchPhase = 'IDLE' | 'PLAYING' | 'FINISHED';
type TreatKind = 'cane' | 'gift' | 'star' | 'coal';

interface FallingTreat {
  id: number;
  kind: TreatKind;
  x: number; // % from left (10..90)
  y: number; // % from top (-10..112)
  speed: number; // % per second
  swayAmp: number;
  swayPhase: number;
  rotation: number;
  rotSpeed: number;
  caught: boolean;
}

interface FloatingPop {
  id: number;
  x: number;
  y: number;
  text: string;
  positive: boolean;
}

interface QuizQuestion {
  target: TradingCard;
  options: string[];
  correctName: string;
}

interface CandyEarnViewProps {
  cards: TradingCard[];
  coins: number;
  candyCanes: number;
  soundEnabled: boolean;
  canClaimDaily: boolean;
  claimingDaily: boolean;
  cooldownUntilMs: number;
  onClaimGameReward: (reward: number) => Promise<{ granted: boolean; reward: number; cooldownSec?: number }>;
  onExchangeCoins: () => Promise<boolean>;
  onClaimDaily: () => void;
  onGoToChristmasBooster: () => void;
}

const ROUND_DURATION_SEC = 20;
const QUIZ_QUESTIONS_COUNT = 5;
const QUIZ_REWARD_PER_CORRECT = 4;

const SNOWFLAKES = Array.from({ length: 16 }).map((_, i) => ({
  id: i,
  left: `${(i * 17 + 7) % 94 + 3}%`,
  top: `${(i * 23 + 11) % 88 + 4}%`,
  size: i % 3 === 0 ? 14 : i % 2 === 0 ? 11 : 8,
  opacity: i % 3 === 0 ? 0.2 : 0.11,
}));

function scoreToCandyReward(score: number): number {
  if (score <= 0) return 0;
  return Math.min(MAX_CANDY_GAME_REWARD, Math.max(1, Math.round(score / 2.2)));
}

function getTreatPoints(kind: TreatKind): number {
  switch (kind) {
    case 'star':
      return 5;
    case 'gift':
      return 3;
    case 'cane':
      return 2;
    case 'coal':
      return -3;
  }
}

function pickRandomTreatKind(): TreatKind {
  const r = Math.random();
  if (r < 0.18) return 'coal';
  if (r < 0.34) return 'star';
  if (r < 0.64) return 'gift';
  return 'cane';
}

function buildQuizRound(cards: TradingCard[]): QuizQuestion[] {
  // Keep cards with unique names so quiz options never show ambiguous duplicates
  const uniqueByName = new Map<string, TradingCard>();
  for (const card of cards) {
    if (!card.imageUrl) continue;
    // Skip cards whose names are already in the pool or too generic
    if (!uniqueByName.has(card.name)) {
      uniqueByName.set(card.name, card);
    }
  }
  const pool = Array.from(uniqueByName.values());
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const targets = shuffled.slice(0, Math.min(QUIZ_QUESTIONS_COUNT, shuffled.length));
  const allNames = pool.map((c) => c.name);

  return targets.map((target) => {
    const distractors = allNames
      .filter((name) => name !== target.name)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const options = [target.name, ...distractors].sort(() => Math.random() - 0.5);
    return {
      target,
      options,
      correctName: target.name,
    };
  });
}

export function CandyEarnView({
  cards,
  coins,
  candyCanes,
  soundEnabled,
  canClaimDaily,
  claimingDaily,
  cooldownUntilMs,
  onClaimGameReward,
  onExchangeCoins,
  onClaimDaily,
  onGoToChristmasBooster,
}: CandyEarnViewProps) {
  const [tab, setTab] = useState<EarnTab>('catch');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [exchanging, setExchanging] = useState(false);

  // Mini-game state
  const [catchPhase, setCatchPhase] = useState<CatchPhase>('IDLE');
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION_SEC);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [caughtCount, setCaughtCount] = useState(0);
  const [treats, setTreats] = useState<FallingTreat[]>([]);
  const [pops, setPops] = useState<FloatingPop[]>([]);
  const [catchClaimed, setCatchClaimed] = useState(false);
  const [catchClaiming, setCatchClaiming] = useState(false);
  const [catchGrantedAmount, setCatchGrantedAmount] = useState<number | null>(null);

  // Refs for smooth 60fps loop
  const nextIdRef = useRef(1);
  const popIdRef = useRef(1);
  const treatsRef = useRef<FallingTreat[]>([]);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const bestComboRef = useRef(0);
  const caughtRef = useRef(0);
  const roundEndRef = useRef(0);
  const lastFrameRef = useRef(0);
  const spawnAccumRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const popTimersRef = useRef<number[]>([]);

  // Quiz state
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>(() => buildQuizRound(cards));
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizSelected, setQuizSelected] = useState<string | null>(null);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [quizClaimed, setQuizClaimed] = useState(false);
  const [quizClaiming, setQuizClaiming] = useState(false);
  const [quizGrantedAmount, setQuizGrantedAmount] = useState<number | null>(null);

  const cooldownRemainingSec = Math.max(0, Math.ceil((cooldownUntilMs - nowMs) / 1000));

  useEffect(() => {
    if (cooldownUntilMs <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= cooldownUntilMs) {
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [cooldownUntilMs]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopLoop();
      for (const t of popTimersRef.current) {
        window.clearTimeout(t);
      }
    };
  }, [stopLoop]);

  const spawnPop = useCallback((x: number, y: number, text: string, positive: boolean) => {
    const id = popIdRef.current++;
    setPops((prev) => [...prev.slice(-6), { id, x, y, text, positive }]);
    const timer = window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== id));
    }, 650);
    popTimersRef.current.push(timer);
  }, []);

  const startCatchGame = useCallback(() => {
    playSoftClick(soundEnabled);
    stopLoop();
    treatsRef.current = [];
    scoreRef.current = 0;
    comboRef.current = 0;
    bestComboRef.current = 0;
    caughtRef.current = 0;
    spawnAccumRef.current = 0.45; // Spawn first treat promptly
    const now = performance.now();
    lastFrameRef.current = now;
    roundEndRef.current = now + ROUND_DURATION_SEC * 1000;

    setTreats([]);
    setPops([]);
    setScore(0);
    setCombo(0);
    setBestCombo(0);
    setCaughtCount(0);
    setTimeLeft(ROUND_DURATION_SEC);
    setCatchClaimed(false);
    setCatchGrantedAmount(null);
    setCatchPhase('PLAYING');

    const tick = (frameNow: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (frameNow - lastFrameRef.current) / 1000));
      lastFrameRef.current = frameNow;
      const remainingMs = roundEndRef.current - frameNow;

      if (remainingMs <= 0) {
        setTimeLeft(0);
        setTreats([]);
        treatsRef.current = [];
        setCatchPhase('FINISHED');
        rafRef.current = null;
        return;
      }

      const elapsedRatio = 1 - remainingMs / (ROUND_DURATION_SEC * 1000);
      const spawnInterval = Math.max(0.36, 0.72 - elapsedRatio * 0.28);
      spawnAccumRef.current += dt;

      if (spawnAccumRef.current >= spawnInterval && treatsRef.current.length < 11) {
        spawnAccumRef.current = 0;
        const kind = pickRandomTreatKind();
        const baseSpeed = kind === 'star' ? 40 : kind === 'coal' ? 36 : 30;
        treatsRef.current.push({
          id: nextIdRef.current++,
          kind,
          x: 11 + Math.random() * 78,
          y: -10,
          speed: baseSpeed + elapsedRatio * 14 + Math.random() * 8,
          swayAmp: kind === 'coal' ? 1.2 : 2.8 + Math.random() * 2.2,
          swayPhase: Math.random() * Math.PI * 2,
          rotation: (Math.random() - 0.5) * 24,
          rotSpeed: (Math.random() - 0.5) * 55,
          caught: false,
        });
      }

      const nextTreats: FallingTreat[] = [];
      for (const item of treatsRef.current) {
        if (item.caught) continue;
        const nextY = item.y + item.speed * dt;
        const nextRot = item.rotation + item.rotSpeed * dt;
        if (nextY < 112) {
          nextTreats.push({ ...item, y: nextY, rotation: nextRot });
        }
      }
      treatsRef.current = nextTreats;
      setTreats(nextTreats);
      setTimeLeft(Math.ceil(remainingMs / 1000));

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [soundEnabled, stopLoop]);

  const handleCatchTreat = (item: FallingTreat) => {
    if (catchPhase !== 'PLAYING' || item.caught) return;
    treatsRef.current = treatsRef.current.map((t) =>
      t.id === item.id ? { ...t, caught: true } : t
    );
    setTreats([...treatsRef.current]);

    const basePts = getTreatPoints(item.kind);
    if (item.kind === 'coal') {
      playCoalThud(soundEnabled);
      comboRef.current = 0;
      scoreRef.current = Math.max(0, scoreRef.current + basePts);
      setCombo(0);
      setScore(scoreRef.current);
      spawnPop(item.x, Math.max(10, item.y), `${basePts}`, false);
    } else {
      const nextCombo = comboRef.current + 1;
      const mult = nextCombo >= 8 ? 3 : nextCombo >= 4 ? 2 : 1;
      const gained = basePts * mult;
      comboRef.current = nextCombo;
      if (nextCombo > bestComboRef.current) {
        bestComboRef.current = nextCombo;
        setBestCombo(nextCombo);
      }
      caughtRef.current += 1;
      scoreRef.current += gained;
      setCombo(nextCombo);
      setCaughtCount(caughtRef.current);
      setScore(scoreRef.current);
      playCandyCatch(soundEnabled, nextCombo);
      spawnPop(
        item.x,
        Math.max(10, item.y),
        mult > 1 ? `+${gained} ×${mult}` : `+${gained}`,
        true
      );
    }
  };

  const potentialCatchReward = scoreToCandyReward(score);

  const handleClaimCatchReward = async () => {
    if (catchClaimed || catchClaiming || potentialCatchReward <= 0 || cooldownRemainingSec > 0) {
      return;
    }
    setCatchClaiming(true);
    try {
      const res = await onClaimGameReward(potentialCatchReward);
      if (res.granted) {
        playCoinChime(soundEnabled);
        setCatchClaimed(true);
        setCatchGrantedAmount(res.reward);
      }
    } finally {
      setCatchClaiming(false);
    }
  };

  // Quiz handlers
  const currentQuestion = quizQuestions[quizIndex];
  const quizReward = quizCorrect * QUIZ_REWARD_PER_CORRECT;

  const handleAnswerQuiz = (optionName: string) => {
    if (quizSelected !== null || !currentQuestion) return;
    setQuizSelected(optionName);
    if (optionName === currentQuestion.correctName) {
      playCandyCatch(soundEnabled, quizCorrect + 2);
      setQuizCorrect((c) => c + 1);
    } else {
      playQuizWrong(soundEnabled);
    }
  };

  const handleNextQuizQuestion = () => {
    playSoftClick(soundEnabled);
    if (quizIndex + 1 >= quizQuestions.length) {
      setQuizDone(true);
    } else {
      setQuizIndex((i) => i + 1);
      setQuizSelected(null);
    }
  };

  const handleRestartQuiz = () => {
    playSoftClick(soundEnabled);
    setQuizQuestions(buildQuizRound(cards));
    setQuizIndex(0);
    setQuizSelected(null);
    setQuizCorrect(0);
    setQuizDone(false);
    setQuizClaimed(false);
    setQuizGrantedAmount(null);
  };

  const handleClaimQuizReward = async () => {
    if (quizClaimed || quizClaiming || quizReward <= 0 || cooldownRemainingSec > 0) return;
    setQuizClaiming(true);
    try {
      const res = await onClaimGameReward(quizReward);
      if (res.granted) {
        playCoinChime(soundEnabled);
        setQuizClaimed(true);
        setQuizGrantedAmount(res.reward);
      }
    } finally {
      setQuizClaiming(false);
    }
  };

  const handleExchange = async () => {
    if (exchanging || coins < CANDY_EXCHANGE_COIN_COST) return;
    setExchanging(true);
    try {
      await onExchangeCoins();
    } finally {
      setExchanging(false);
    }
  };

  const boosterProgressPct = useMemo(
    () => Math.min(100, Math.round((candyCanes / XMAS_BOOSTER_PRICE) * 100)),
    [candyCanes]
  );
  const missingForBooster = Math.max(0, XMAS_BOOSTER_PRICE - candyCanes);
  const canExchange = coins >= CANDY_EXCHANGE_COIN_COST;
  const comboMult = combo >= 8 ? 3 : combo >= 4 ? 2 : 1;

  const switchTab = (next: EarnTab) => {
    if (next === tab) return;
    playSoftClick(soundEnabled);
    if (next !== 'catch' && catchPhase === 'PLAYING') {
      stopLoop();
      setCatchPhase('IDLE');
      setTreats([]);
    }
    setTab(next);
  };

  return (
    <section className="animate-view-enter mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-5 py-10 sm:py-14">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-wider text-rose-300/90">
            Edycja Świąteczna · Zdobywaj laski cukrowe
          </p>
          <h1 className="font-display mt-1 text-[clamp(2rem,3.5vw,2.8rem)] font-bold tracking-tight text-[#f7f2e8] leading-tight">
            Warsztat lasek cukrowych
          </h1>
          <p className="mt-1.5 text-sm text-[#b8b1a6]">
            Graj w świąteczną mini-grę, rozpoznawaj karty w quizie lub wymieniaj monety na laski cukrowe do boostera Świątecznego.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-lg border border-rose-400/35 bg-[#241418] px-4 py-2 text-sm tabular-nums">
            <CandyCane className="h-4 w-4 text-rose-300" />
            <span className="font-mono font-bold text-rose-100">{formatCoins(candyCanes)}</span>
            <span className="text-xs text-rose-200/75">lasek</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#f3dc8a]/30 bg-[#171b24] px-4 py-2 text-sm tabular-nums">
            <Coins className="h-4 w-4 text-[#f3dc8a]" />
            <span className="font-mono font-bold text-[#f7f2e8]">{formatCoins(coins)}</span>
            <span className="text-xs text-[#9c968d]">monet</span>
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="mt-6 flex items-center gap-6 border-b border-white/10">
        <button
          type="button"
          onClick={() => switchTab('catch')}
          className={`relative inline-flex items-center gap-2 pb-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'catch' ? 'text-[#f3dc8a]' : 'text-[#a8a298] hover:text-white'
          }`}
        >
          <CandyCane className="h-4 w-4" />
          Łap prezenty
          <span className="font-mono text-[11px] font-normal text-rose-300/85">
            do +{MAX_CANDY_GAME_REWARD}
          </span>
          {tab === 'catch' && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#c81e2b]" />}
        </button>

        <button
          type="button"
          onClick={() => switchTab('quiz')}
          className={`relative inline-flex items-center gap-2 pb-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'quiz' ? 'text-[#f3dc8a]' : 'text-[#a8a298] hover:text-white'
          }`}
        >
          <HelpCircle className="h-4 w-4" />
          Quiz kart
          <span className="font-mono text-[11px] font-normal text-rose-300/85">
            do +{QUIZ_QUESTIONS_COUNT * QUIZ_REWARD_PER_CORRECT}
          </span>
          {tab === 'quiz' && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#c81e2b]" />}
        </button>
      </div>

      {/* Main Content Grid */}
      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-[1fr_340px]">
        {/* Left Interactive Panel */}
        <div>
          {tab === 'catch' ? (
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#12161f] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]">
              {/* Arena Top HUD */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#161b25]/90 px-5 py-3.5 text-xs tabular-nums">
                <div className="flex items-center gap-4">
                  <span className="text-[#a8a298]">
                    Punkty:{' '}
                    <strong className="font-mono text-sm text-[#f7f2e8]">{score}</strong>
                  </span>
                  <span className="text-[#a8a298]">
                    Seria:{' '}
                    <strong
                      className={`font-mono text-sm ${
                        comboMult >= 3
                          ? 'text-[#f3dc8a]'
                          : comboMult === 2
                            ? 'text-emerald-300'
                            : 'text-[#e5dfd5]'
                      }`}
                    >
                      {combo} {comboMult > 1 ? `(×${comboMult})` : ''}
                    </strong>
                  </span>
                  <span className="hidden sm:inline text-[#a8a298]">
                    Nagroda:{' '}
                    <strong className="font-mono text-sm text-rose-300">
                      +{potentialCatchReward}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#f3dc8a]">
                  <span>{catchPhase === 'PLAYING' ? `${timeLeft} s` : `${ROUND_DURATION_SEC} s`}</span>
                </div>
              </div>

              {/* Timer bar */}
              <div className="h-[3px] w-full bg-white/6">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-[#f3dc8a] to-rose-400 transition-[width] duration-200 ease-linear"
                  style={{
                    width:
                      catchPhase === 'PLAYING'
                        ? `${Math.max(0, (timeLeft / ROUND_DURATION_SEC) * 100)}%`
                        : catchPhase === 'FINISHED'
                          ? '0%'
                          : '100%',
                  }}
                />
              </div>

              {/* Snowfield Arena */}
              <div
                className="relative h-[390px] sm:h-[430px] select-none overflow-hidden"
                style={{
                  background:
                    'radial-gradient(ellipse 90% 70% at 50% 18%, rgba(22, 101, 52, 0.24) 0%, rgba(16, 24, 38, 0.92) 55%, rgba(13, 15, 22, 1) 100%)',
                }}
              >
                {/* Decorative Snowflakes */}
                {SNOWFLAKES.map((flake) => (
                  <Snowflake
                    key={flake.id}
                    aria-hidden="true"
                    className="pointer-events-none absolute text-white"
                    style={{
                      left: flake.left,
                      top: flake.top,
                      width: flake.size,
                      height: flake.size,
                      opacity: flake.opacity,
                    }}
                  />
                ))}

                {/* Subtle horizon glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-rose-950/25 to-transparent"
                />

                {/* Falling Treats */}
                {catchPhase === 'PLAYING' &&
                  treats.map((item) => {
                    const swayX = Math.sin(item.y * 0.08 + item.swayPhase) * item.swayAmp;
                    const styles =
                      item.kind === 'star'
                        ? 'border-amber-300/75 bg-amber-400/20 text-[#ffe08a] shadow-[0_0_24px_rgba(255,224,138,0.4)]'
                        : item.kind === 'gift'
                          ? 'border-emerald-300/70 bg-emerald-500/20 text-emerald-200 shadow-[0_0_20px_rgba(52,211,153,0.32)]'
                          : item.kind === 'cane'
                            ? 'border-rose-300/75 bg-rose-500/25 text-rose-100 shadow-[0_0_20px_rgba(251,113,133,0.35)]'
                            : 'border-white/20 bg-[#1a181c] text-[#8d8585] shadow-[0_6px_16px_rgba(0,0,0,0.65)]';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={
                          item.kind === 'coal'
                            ? 'Węgielek'
                            : item.kind === 'star'
                              ? 'Złota gwiazdka'
                              : item.kind === 'gift'
                                ? 'Prezent'
                                : 'Laska cukrowa'
                        }
                        onPointerDown={(e) => {
                          e.preventDefault();
                          handleCatchTreat(item);
                        }}
                        className={`absolute flex h-14 w-14 sm:h-16 sm:w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border-2 backdrop-blur-sm transition-transform active:scale-90 cursor-pointer touch-none ${styles}`}
                        style={{
                          left: `${Math.min(92, Math.max(8, item.x + swayX))}%`,
                          top: `${item.y}%`,
                          transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                        }}
                      >
                        {item.kind === 'cane' && <CandyCane className="h-7 w-7 sm:h-8 sm:w-8" />}
                        {item.kind === 'gift' && <Gift className="h-7 w-7 sm:h-8 sm:w-8" />}
                        {item.kind === 'star' && <Star className="h-7 w-7 sm:h-8 sm:w-8 fill-current" />}
                        {item.kind === 'coal' && (
                          <span className="h-6 w-6 rounded-full bg-gradient-to-br from-[#52525b] via-[#27272a] to-[#09090b] ring-1 ring-white/20" />
                        )}
                      </button>
                    );
                  })}

                {/* Floating score pops */}
                {pops.map((pop) => (
                  <span
                    key={pop.id}
                    aria-hidden="true"
                    className={`pointer-events-none absolute -translate-x-1/2 font-mono text-sm sm:text-base font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                      pop.positive ? 'text-[#f3dc8a]' : 'text-rose-400'
                    }`}
                    style={{ left: `${pop.x}%`, top: `${pop.y}%` }}
                  >
                    {pop.text}
                  </span>
                ))}

                {/* IDLE Overlay */}
                {catchPhase === 'IDLE' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/40 bg-rose-500/15 text-rose-200 shadow-[0_12px_36px_-10px_rgba(244,63,94,0.45)]">
                      <CandyCane className="h-8 w-8" />
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f7f2e8]">
                      Łap spadające prezenty
                    </h2>
                    <p className="mt-2 max-w-md text-sm text-[#c4bdb2]">
                      Klikaj lub dotykaj laski cukrowe (+2), prezenty (+3) i gwiazdki (+5). Buduj serię ×2 i ×3 — omijaj ciemne węgielki (-3)!
                    </p>

                    <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-[#b8b1a6]">
                      <span className="inline-flex items-center gap-1.5">
                        <CandyCane className="h-3.5 w-3.5 text-rose-300" /> +2 pkt
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Gift className="h-3.5 w-3.5 text-emerald-300" /> +3 pkt
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Star className="h-3.5 w-3.5 text-[#ffe08a] fill-current" /> +5 pkt
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-3 w-3 rounded-full bg-[#3f3f46] ring-1 ring-white/25" /> -3 pkt
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={startCatchGame}
                      className="mt-7 inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-gradient-to-r from-[#166534] to-[#991b1b] px-7 py-2.5 text-sm font-semibold text-[#fffaf0] shadow-[0_12px_28px_-8px_rgba(22,101,52,0.75)] ring-1 ring-[#f3dc8a]/35 transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Rozpocznij rundę ({ROUND_DURATION_SEC} s)
                    </button>
                  </div>
                )}

                {/* FINISHED Overlay */}
                {catchPhase === 'FINISHED' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0d0f14]/82 px-6 text-center backdrop-blur-sm">
                    <Sparkles className="h-9 w-9 text-[#f3dc8a]" />
                    <h2 className="font-display mt-2 text-3xl font-bold text-[#f7f2e8]">
                      Koniec rundy!
                    </h2>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-6 text-sm tabular-nums">
                      <div>
                        <div className="text-xs text-[#9c968d]">Wynik</div>
                        <div className="font-mono text-2xl font-bold text-white">{score} pkt</div>
                      </div>
                      <div>
                        <div className="text-xs text-[#9c968d]">Złapane</div>
                        <div className="font-mono text-2xl font-bold text-emerald-300">
                          {caughtCount}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#9c968d]">Najlepsza seria</div>
                        <div className="font-mono text-2xl font-bold text-[#f3dc8a]">
                          ×{bestCombo >= 8 ? 3 : bestCombo >= 4 ? 2 : 1} ({bestCombo})
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-rose-400/35 bg-[#241418] px-4 py-2 text-sm font-semibold text-rose-100 tabular-nums">
                      <CandyCane className="h-4 w-4 text-rose-300" />
                      {catchClaimed
                        ? `Odebrano +${catchGrantedAmount ?? potentialCatchReward} lasek cukrowych!`
                        : potentialCatchReward > 0
                          ? `Nagroda do odbioru: +${potentialCatchReward} lasek cukrowych`
                          : 'Tym razem bez lasek — spróbuj ponownie!'}
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      {!catchClaimed && potentialCatchReward > 0 && (
                        <button
                          type="button"
                          disabled={catchClaiming || cooldownRemainingSec > 0}
                          onClick={handleClaimCatchReward}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#d4af37] px-6 py-2.5 text-sm font-bold text-[#17120c] transition-colors hover:bg-[#e5c24f] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer tabular-nums"
                        >
                          <CandyCane className="h-4 w-4" />
                          {cooldownRemainingSec > 0
                            ? `Odczekaj ${cooldownRemainingSec} s`
                            : catchClaiming
                              ? 'Zapisywanie...'
                              : `Odbierz +${potentialCatchReward} lasek`}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={startCatchGame}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#1b202b] px-5 py-2.5 text-sm font-semibold text-[#f4f1ea] transition-colors hover:border-white/30 hover:bg-[#242a38] cursor-pointer"
                      >
                        <RefreshCw className="h-4 w-4" />
                        Zagraj ponownie
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#12161f] p-5 sm:p-7 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.85)]">
              {!quizDone && currentQuestion ? (
                <div className="flex flex-col gap-6">
                  <div className="flex items-center justify-between gap-4 border-b border-white/8 pb-4 text-xs tabular-nums">
                    <span className="font-semibold text-[#e5dfd5]">
                      Pytanie {quizIndex + 1} / {quizQuestions.length}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-rose-200">
                      <CandyCane className="h-3.5 w-3.5 text-rose-300" />
                      +{quizReward} lasek (po +{QUIZ_REWARD_PER_CORRECT} za poprawną)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-[220px_1fr] items-center">
                    {/* Mystery Card Art Preview (name hidden) */}
                    <div className="mx-auto flex aspect-[4/3] w-full max-w-[260px] items-center justify-center overflow-hidden rounded-xl border border-[#f3dc8a]/25 bg-[#0b0d12] p-2">
                      <img
                        src={currentQuestion.target.imageUrl}
                        alt="Zgadnij kartę z ilustracji"
                        className="h-full w-full rounded-lg object-contain"
                        draggable={false}
                      />
                    </div>

                    <div className="flex flex-col">
                      <h2 className="font-display text-2xl font-bold text-[#f7f2e8]">
                        Jak nazywa się ta karta?
                      </h2>
                      <p className="mt-1 text-xs text-[#9c968d]">
                        Seria: {currentQuestion.target.setName} · {currentQuestion.target.typeLabel} ·{' '}
                        {currentQuestion.target.hp} HP
                      </p>

                      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {currentQuestion.options.map((opt) => {
                          const isPicked = quizSelected === opt;
                          const isRight = opt === currentQuestion.correctName;
                          const reveal = quizSelected !== null;

                          let btnClass =
                            'border-white/12 bg-[#181d27] text-[#f4f1ea] hover:border-[#f3dc8a]/45 hover:bg-[#202634] cursor-pointer';
                          if (reveal) {
                            if (isRight) {
                              btnClass =
                                'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 cursor-default';
                            } else if (isPicked) {
                              btnClass =
                                'border-rose-400/60 bg-rose-500/20 text-rose-100 cursor-default';
                            } else {
                              btnClass =
                                'border-white/8 bg-[#141820] text-[#78726a] cursor-default';
                            }
                          }

                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={reveal}
                              onClick={() => handleAnswerQuiz(opt)}
                              className={`flex min-h-[48px] items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-left text-sm font-semibold transition-colors ${btnClass}`}
                            >
                              <span className="truncate">{opt}</span>
                              {reveal && isRight && (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                              )}
                              {reveal && isPicked && !isRight && (
                                <XCircle className="h-4 w-4 shrink-0 text-rose-300" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {quizSelected !== null && (
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                          <span
                            className={`text-xs font-semibold ${
                              quizSelected === currentQuestion.correctName
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            }`}
                          >
                            {quizSelected === currentQuestion.correctName
                              ? `Dobrze! +${QUIZ_REWARD_PER_CORRECT} laski cukrowe.`
                              : `Poprawna odpowiedź: ${currentQuestion.correctName}`}
                          </span>
                          <button
                            type="button"
                            onClick={handleNextQuizQuestion}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#d4af37] px-5 py-2 text-xs font-bold text-[#17120c] transition-colors hover:bg-[#e5c24f] cursor-pointer"
                          >
                            <span>
                              {quizIndex + 1 >= quizQuestions.length
                                ? 'Zobacz wynik'
                                : 'Następne pytanie'}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center py-8 text-center">
                  <Sparkles className="h-9 w-9 text-[#f3dc8a]" />
                  <h2 className="font-display mt-2 text-3xl font-bold text-[#f7f2e8]">
                    Wynik quizu: {quizCorrect} / {quizQuestions.length}
                  </h2>
                  <p className="mt-2 text-sm text-[#c4bdb2]">
                    {quizClaimed
                      ? `Odebrano +${quizGrantedAmount ?? quizReward} lasek cukrowych!`
                      : quizReward > 0
                        ? `Zdobyłeś +${quizReward} lasek cukrowych za poprawne odpowiedzi.`
                        : 'Nie udało się odpowiedzieć poprawnie — spróbuj ponownie!'}
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    {!quizClaimed && quizReward > 0 && (
                      <button
                        type="button"
                        disabled={quizClaiming || cooldownRemainingSec > 0}
                        onClick={handleClaimQuizReward}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#d4af37] px-6 py-2.5 text-sm font-bold text-[#17120c] transition-colors hover:bg-[#e5c24f] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer tabular-nums"
                      >
                        <CandyCane className="h-4 w-4" />
                        {cooldownRemainingSec > 0
                          ? `Odczekaj ${cooldownRemainingSec} s`
                          : quizClaiming
                            ? 'Zapisywanie...'
                            : `Odbierz +${quizReward} lasek`}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleRestartQuiz}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#1b202b] px-5 py-2.5 text-sm font-semibold text-[#f4f1ea] transition-colors hover:border-white/30 hover:bg-[#242a38] cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Nowy zestaw pytań
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="mt-3 text-xs text-[#8f8980] tabular-nums">
            Limit przerwy między odbiorami nagród z gier: {CANDY_GAME_COOLDOWN_SEC} s · Maks. nagroda za rundę: +{MAX_CANDY_GAME_REWARD} lasek cukrowych.
          </p>
        </div>

        {/* Right Utility Sidebar */}
        <aside className="flex flex-col gap-5">
          {/* Booster Progress Card */}
          <div className="rounded-2xl border border-emerald-400/25 bg-[#111916] p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold tracking-wider text-emerald-300/90">
                Booster Świąteczny
              </span>
              <span className="font-mono text-xs font-bold text-[#f3dc8a] tabular-nums">
                {candyCanes}/{XMAS_BOOSTER_PRICE}
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-[#f3dc8a] to-rose-400 transition-all duration-300"
                style={{ width: `${boosterProgressPct}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs text-[#c2ccc6] tabular-nums">
              {missingForBooster === 0
                ? 'Masz wystarczająco lasek cukrowych, aby otworzyć booster!'
                : `Brakuje jeszcze ${formatCoins(missingForBooster)} lasek do kolejnej paczki świątecznej.`}
            </p>
            <button
              type="button"
              onClick={() => {
                playSoftClick(soundEnabled);
                onGoToChristmasBooster();
              }}
              className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#166534] to-[#991b1b] px-4 py-2 text-sm font-semibold text-[#fffaf0] ring-1 ring-[#f3dc8a]/30 transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer"
            >
              <PackageOpen className="h-4 w-4" />
              Przejdź do boostera
            </button>
          </div>

          {/* Coin -> Candy Cane Exchange */}
          <div className="rounded-2xl border border-[#f3dc8a]/25 bg-[#151820] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#f3dc8a]/90">
              <Coins className="h-3.5 w-3.5" />
              Kantor świąteczny
            </div>
            <p className="mt-2 text-sm font-semibold text-[#f7f2e8] tabular-nums">
              {formatCoins(CANDY_EXCHANGE_COIN_COST)} monet → +{formatCoins(CANDY_EXCHANGE_REWARD)} lasek cukrowych
            </p>
            <p className="mt-1 text-xs text-[#9c968d]">
              Szybka wymiana nadmiaru monet zdobytych na rynku lub ze sprzedaży duplikatów.
            </p>
            <button
              type="button"
              disabled={!canExchange || exchanging}
              onClick={handleExchange}
              className={`mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors tabular-nums ${
                canExchange && !exchanging
                  ? 'border border-rose-400/40 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30 cursor-pointer'
                  : 'border border-white/10 bg-[#1c202a] text-[#7c766d] cursor-not-allowed'
              }`}
            >
              <CandyCane className="h-4 w-4" />
              {exchanging
                ? 'Wymienianie...'
                : canExchange
                  ? `Wymień ${CANDY_EXCHANGE_COIN_COST} monet`
                  : `Potrzeba ${CANDY_EXCHANGE_COIN_COST} monet`}
            </button>
          </div>

          {/* Daily Reward Reminder */}
          <div className="rounded-2xl border border-white/10 bg-[#151820] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-emerald-300/90">
              <Gift className="h-3.5 w-3.5" />
              Codzienna nagroda
            </div>
            <p className="mt-2 text-sm font-semibold text-[#f7f2e8] tabular-nums">
              +{formatCoins(DAILY_REWARD_COINS)} monet i +{formatCoins(DAILY_REWARD_CANDY_CANES)} lasek
            </p>
            <p className="mt-1 text-xs text-[#9c968d]">
              {canClaimDaily
                ? 'Dzisiejsza świąteczna premia czeka do odebrania.'
                : 'Dzisiejsza nagroda została już odebrana. Wróć jutro!'}
            </p>
            <button
              type="button"
              disabled={!canClaimDaily || claimingDaily}
              onClick={onClaimDaily}
              className={`mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                canClaimDaily && !claimingDaily
                  ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/45 hover:bg-emerald-500/35 cursor-pointer'
                  : 'border border-white/10 bg-[#1c202a] text-[#7c766d] cursor-not-allowed'
              }`}
            >
              <Gift className="h-4 w-4" />
              {canClaimDaily
                ? claimingDaily
                  ? 'Odbieranie...'
                  : 'Odbierz dzienną nagrodę'
                : 'Odebrano dzisiaj'}
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
}
