import { useState, useEffect, useRef, useCallback, type CSSProperties } from 'react';
import {
  RotateCw,
  Layers,
  PackageOpen,
  Coins,
  Store,
  Tag,
  ArrowRight,
  Sparkles,
  Check,
  CandyCane,
  Lock,
  Snowflake,
} from 'lucide-react';
import type { TradingCard } from '../data/cards';
import {
  CARDS_PER_BOOSTER,
  getCardMarketPrice,
  formatCoins,
  RESCUE_COINS,
} from '../data/economy';
import { BoosterPack } from './BoosterPack';
import { PolandCard } from './PolandCard';
import { CardBackEmblem } from './EnergyIcon';
import {
  playFoilRustle,
  playTearTick,
  playPackTear,
  playCardSlide,
  playHoloReveal,
  playFullArtReveal,
  playCardFlip,
  playSoftClick,
} from '../utils/sound';

type StageState = 'SEALED' | 'TEARING' | 'REVEAL' | 'INSPECT' | 'SUMMARY';

interface PulledSlot {
  card: TradingCard;
  isNew: boolean;
}

interface BoosterStageProps {
  allCards: TradingCard[];
  ww2Cards: TradingCard[];
  ww2CoverCard: TradingCard;
  modernCards: TradingCard[];
  modernCoverCard: TradingCard;
  xmasCards: TradingCard[];
  xmasCoverCard: TradingCard;
  unlockedIds: string[];
  counts: Record<string, number>;
  coins: number;
  candyCanes: number;
  boosterPrice: number;
  xmasBoosterPrice: number;
  canClaimBonus: boolean;
  soundEnabled: boolean;
  packsOpened: number;
  onPurchaseBooster: (cardIds: string[]) => Promise<boolean> | boolean;
  onPurchaseChristmasBooster: (cardIds: string[]) => Promise<boolean> | boolean;
  onCardPulled: (cardId: string) => void;
  onSellCard: (card: TradingCard, price: number) => void;
  onClaimBonus: () => void;
  onOpenMarket: () => void;
  onOpenCandyEarn: () => void;
  onOpenAlbum: () => void;
  onOpenInspector: (cardId: string) => void;
  initialPack?: 'ww2' | 'modern' | 'christmas';
}

const STANDARD_SLOT_FULL_ART_CHANCE = 0.1;
const HIT_SLOT_FULL_ART_CHANCE = 0.35;
const STANDARD_SLOT_MYTHIC_CHANCE = 0.015;
const HIT_SLOT_MYTHIC_CHANCE = 0.06;
const GOD_PACK_CHANCE = 0.00001; // 0.001% (1 na 100 000 boosterów)

const CONFETTI_BASE = Array.from({ length: 28 }).map((_, i) => {
  const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.14;
  const dist = 135 + (i % 4) * 52;
  const shape = i % 3;
  return {
    id: i,
    sx: `${Math.round(Math.cos(angle) * dist)}px`,
    sy: `${Math.round(Math.sin(angle) * dist - 24)}px`,
    rot: `${(i % 2 === 0 ? 1 : -1) * (180 + (i % 5) * 90)}deg`,
    width: shape === 0 ? 9 : shape === 1 ? 6 : 5,
    height: shape === 0 ? 4 : shape === 1 ? 6 : 11,
    radius: shape === 1 ? '9999px' : '2px',
  };
});

const TEAR_SPARKS = Array.from({ length: 16 }).map((_, i) => {
  const angle = -Math.PI + (i / 15) * Math.PI;
  const dist = 80 + (i % 3) * 58;
  return {
    id: i,
    sx: `${Math.round(Math.cos(angle) * dist)}px`,
    sy: `${Math.round(Math.sin(angle) * dist - 65)}px`,
    rot: `${(i % 2 === 0 ? 1 : -1) * (140 + i * 20)}deg`,
    color: i % 2 === 0 ? '#f3dc8a' : i % 3 === 0 ? '#ffffff' : '#e0313f',
    size: i % 2 === 0 ? 6 : 4,
  };
});

const RAYS = Array.from({ length: 16 }).map((_, i) => `${i * 22.5}deg`);

const AMBIENT_MOTES = [
  { id: 0, left: '14%', top: '24%', size: 3, mx: '16px', my: '-34px', md: '11s', mdelay: '0s' },
  { id: 1, left: '84%', top: '20%', size: 2.5, mx: '-18px', my: '-26px', md: '9.5s', mdelay: '1.2s' },
  { id: 2, left: '22%', top: '72%', size: 2.5, mx: '20px', my: '-38px', md: '12s', mdelay: '2.4s' },
  { id: 3, left: '76%', top: '68%', size: 3, mx: '-14px', my: '-30px', md: '10.5s', mdelay: '0.8s' },
  { id: 4, left: '50%', top: '16%', size: 2, mx: '10px', my: '-22px', md: '8.5s', mdelay: '3.1s' },
  { id: 5, left: '34%', top: '42%', size: 2, mx: '-12px', my: '-28px', md: '13s', mdelay: '1.7s' },
  { id: 6, left: '66%', top: '46%', size: 2, mx: '15px', my: '-32px', md: '10s', mdelay: '2.9s' },
  { id: 7, left: '90%', top: '52%', size: 2.5, mx: '-16px', my: '-24px', md: '11.5s', mdelay: '0.4s' },
];

function pickPackCards(
  cards: TradingCard[],
  unlockedIds: string[],
  packSize = CARDS_PER_BOOSTER
): { slots: PulledSlot[]; isGodPack: boolean } {
  const standard = cards.filter((c) => !c.isFullArt);
  const fullArtOnly = cards.filter((c) => c.isFullArt && !c.isMythic);
  const mythic = cards.filter((c) => c.isMythic);
  const allFullArt = cards.filter((c) => c.isFullArt);
  const seenInPack = new Set<string>();
  const picked: TradingCard[] = [];

  const isGodPack = allFullArt.length > 0 && Math.random() < GOD_PACK_CHANCE;

  for (let i = 0; i < packSize; i++) {
    let tier: TradingCard[];
    if (isGodPack) {
      tier = allFullArt;
    } else {
      const isHitSlot = i === packSize - 1;
      const mythicChance = isHitSlot ? HIT_SLOT_MYTHIC_CHANCE : STANDARD_SLOT_MYTHIC_CHANCE;
      const fullArtChance = isHitSlot ? HIT_SLOT_FULL_ART_CHANCE : STANDARD_SLOT_FULL_ART_CHANCE;
      const roll = Math.random();
      if (mythic.length > 0 && roll < mythicChance) {
        tier = mythic;
      } else if (fullArtOnly.length > 0 && roll < fullArtChance) {
        tier = fullArtOnly;
      } else {
        tier = standard.length > 0 ? standard : cards;
      }
    }

    // Avoid duplicate cards inside the same booster when possible
    const freshInTier = tier.filter((c) => !seenInPack.has(c.id));
    const candidateTier = freshInTier.length > 0 ? freshInTier : tier;

    const chosen = candidateTier[Math.floor(Math.random() * candidateTier.length)];
    seenInPack.add(chosen.id);
    picked.push(chosen);
  }

  // Order cards so Full Art and Mythic Full Art cards land at the end of the reveal stack
  const tierRank = (c: TradingCard) => (c.isMythic ? 2 : c.isFullArt ? 1 : 0);
  picked.sort((a, b) => tierRank(a) - tierRank(b));

  const seenForNewFlag = new Set(unlockedIds);
  const slots = picked.map((card) => {
    const isNew = !seenForNewFlag.has(card.id);
    seenForNewFlag.add(card.id);
    return { card, isNew };
  });

  return { slots, isGodPack };
}

function getRevealColors(card: TradingCard) {
  if (card.isMythic) {
    return {
      halo: 'radial-gradient(circle, rgba(192,132,252,0.48) 0%, rgba(56,189,248,0.3) 34%, rgba(255,224,138,0.22) 58%, transparent 78%)',
      flash:
        'radial-gradient(circle, rgba(255,253,245,0.98) 0%, rgba(192,132,252,0.68) 34%, rgba(56,189,248,0.34) 58%, transparent 80%)',
      ringA: 'border-[#e9d5ff]/95',
      ringB: 'border-[#38bdf8]/92',
      ray: 'from-[#c084fc]/0 via-[#fff0a8]/95 to-white',
      confetti: ['#e9d5ff', '#c084fc', '#38bdf8', '#f472b6', '#ffe08a'],
    };
  }

  const isFullArt = Boolean(card.isFullArt);
  if (isFullArt) {
    return {
      halo: 'radial-gradient(circle, rgba(255,232,163,0.38) 0%, rgba(182,140,255,0.22) 38%, rgba(200,30,43,0.12) 60%, transparent 78%)',
      flash:
        'radial-gradient(circle, rgba(255,253,240,0.95) 0%, rgba(255,220,130,0.6) 36%, rgba(195,166,255,0.25) 60%, transparent 78%)',
      ringA: 'border-[#fff2b2]/95',
      ringB: 'border-[#c3a6ff]/90',
      ray: 'from-[#fff3b8]/0 via-[#f6d365]/95 to-white',
      confetti: ['#fff3b8', '#ff8fa3', '#7de2d1', '#c3a6ff', '#f3dc8a'],
    };
  }

  switch (card.artTheme) {
    case 'frost':
      return {
        halo: 'radial-gradient(circle, rgba(196,170,255,0.32) 0%, rgba(124,77,178,0.2) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(248,243,255,0.88) 0%, rgba(182,152,240,0.45) 38%, rgba(92,54,142,0) 72%)',
        ringA: 'border-[#dfd0ff]/85',
        ringB: 'border-[#a78bfa]/75',
        ray: 'from-[#d8c8ff]/0 via-[#cbb3ff]/90 to-white',
        confetti: ['#e7dcff', '#a78bfa', '#fff8ec', '#e0313f'],
      };
    case 'ash':
      return {
        halo: 'radial-gradient(circle, rgba(203,213,225,0.3) 0%, rgba(200,30,43,0.16) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(241,245,249,0.85) 0%, rgba(148,163,184,0.42) 38%, rgba(200,30,43,0) 72%)',
        ringA: 'border-[#dce3ec]/85',
        ringB: 'border-[#e0313f]/75',
        ray: 'from-[#cbd5e1]/0 via-[#cbd5e1]/90 to-white',
        confetti: ['#e2e8f0', '#94a3b8', '#e0313f', '#ffffff'],
      };
    case 'cobalt':
      return {
        halo: 'radial-gradient(circle, rgba(118,162,232,0.32) 0%, rgba(165,36,64,0.18) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(235,244,255,0.88) 0%, rgba(105,152,224,0.48) 38%, rgba(140,30,52,0) 72%)',
        ringA: 'border-[#93c5fd]/88',
        ringB: 'border-[#b82846]/80',
        ray: 'from-[#93c5fd]/0 via-[#60a5fa]/92 to-white',
        confetti: ['#93c5fd', '#ffffff', '#c82b47', '#f3dc8a'],
      };
    case 'sakura':
      return {
        halo: 'radial-gradient(circle, rgba(244,114,182,0.32) 0%, rgba(31,92,89,0.22) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(255,240,247,0.92) 0%, rgba(244,114,182,0.48) 38%, rgba(31,92,89,0) 72%)',
        ringA: 'border-[#f9a8d4]/90',
        ringB: 'border-[#2dd4bf]/80',
        ray: 'from-[#f9a8d4]/0 via-[#f472b6]/92 to-white',
        confetti: ['#f9a8d4', '#f472b6', '#2dd4bf', '#fff7fb'],
      };
    case 'emerald':
      return {
        halo: 'radial-gradient(circle, rgba(52,211,153,0.3) 0%, rgba(184,147,66,0.2) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(240,255,245,0.9) 0%, rgba(52,211,153,0.46) 38%, rgba(143,28,43,0) 72%)',
        ringA: 'border-[#6ee7b7]/90',
        ringB: 'border-[#f3dc8a]/80',
        ray: 'from-[#6ee7b7]/0 via-[#34d399]/92 to-white',
        confetti: ['#34d399', '#f3dc8a', '#ffffff', '#c82b3b'],
      };
    case 'khaki':
      return {
        halo: 'radial-gradient(circle, rgba(168,156,98,0.34) 0%, rgba(82,89,55,0.22) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(245,240,220,0.9) 0%, rgba(168,156,98,0.48) 38%, rgba(30,49,82,0) 72%)',
        ringA: 'border-[#d4c083]/90',
        ringB: 'border-[#878b56]/85',
        ray: 'from-[#d4c083]/0 via-[#a89c62]/92 to-white',
        confetti: ['#d4c083', '#878b56', '#3b5998', '#c82b3b'],
      };
    case 'amber':
      return {
        halo: 'radial-gradient(circle, rgba(251,146,60,0.36) 0%, rgba(27,42,74,0.24) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(255,242,214,0.94) 0%, rgba(251,146,60,0.5) 38%, rgba(27,42,74,0) 72%)',
        ringA: 'border-[#fdba74]/92',
        ringB: 'border-[#60a5fa]/85',
        ray: 'from-[#ffd573]/0 via-[#fb923c]/95 to-white',
        confetti: ['#fb923c', '#ffd573', '#d94f30', '#60a5fa'],
      };
    case 'saffron':
      return {
        halo: 'radial-gradient(circle, rgba(253,224,71,0.34) 0%, rgba(158,42,31,0.24) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(254,249,195,0.94) 0%, rgba(234,179,8,0.52) 38%, rgba(143,40,28,0) 72%)',
        ringA: 'border-[#fde047]/92',
        ringB: 'border-[#b91c1c]/85',
        ray: 'from-[#fef08a]/0 via-[#eab308]/95 to-white',
        confetti: ['#fde047', '#f59e0b', '#b91c1c', '#fef3c7'],
      };
    case 'turquoise':
      return {
        halo: 'radial-gradient(circle, rgba(34,211,238,0.34) 0%, rgba(201,143,22,0.22) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(236,254,255,0.94) 0%, rgba(34,211,238,0.5) 38%, rgba(201,143,22,0) 72%)',
        ringA: 'border-[#5eead4]/92',
        ringB: 'border-[#facc15]/85',
        ray: 'from-[#99f6e4]/0 via-[#22d3ee]/95 to-white',
        confetti: ['#2dd4bf', '#22d3ee', '#fde047', '#f0fdfa'],
      };
    case 'cinnabar':
      return {
        halo: 'radial-gradient(circle, rgba(181,51,36,0.34) 0%, rgba(30,46,82,0.24) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(252,243,232,0.94) 0%, rgba(181,51,36,0.5) 38%, rgba(30,46,82,0) 72%)',
        ringA: 'border-[#e06a56]/92',
        ringB: 'border-[#6b85c2]/85',
        ray: 'from-[#f5d0a9]/0 via-[#dc4b3e]/95 to-white',
        confetti: ['#dc4b3e', '#d9983c', '#6b85c2', '#f7efe3'],
      };
    case 'bamboo':
      return {
        halo: 'radial-gradient(circle, rgba(192,132,252,0.34) 0%, rgba(168,113,44,0.24) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(250,245,255,0.94) 0%, rgba(192,132,252,0.5) 38%, rgba(133,77,14,0) 72%)',
        ringA: 'border-[#d8b4fe]/92',
        ringB: 'border-[#d97706]/85',
        ray: 'from-[#fef08a]/0 via-[#c084fc]/95 to-white',
        confetti: ['#fde68a', '#c084fc', '#d97706', '#f5f3ff'],
      };
    case 'tulip':
      return {
        halo: 'radial-gradient(circle, rgba(184,92,45,0.34) 0%, rgba(201,87,114,0.22) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(253,245,242,0.94) 0%, rgba(217,119,66,0.5) 38%, rgba(29,46,89,0) 72%)',
        ringA: 'border-[#e08b5f]/92',
        ringB: 'border-[#c95772]/85',
        ray: 'from-[#f5d6c6]/0 via-[#d97742]/95 to-white',
        confetti: ['#d97742', '#d45d79', '#4a649e', '#f7f2f4'],
      };
    case 'maple':
      return {
        halo: 'radial-gradient(circle, rgba(234,88,12,0.36) 0%, rgba(40,71,48,0.28) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(255,247,237,0.95) 0%, rgba(234,88,12,0.55) 38%, rgba(26,46,32,0) 72%)',
        ringA: 'border-[#f59e0b]/92',
        ringB: 'border-[#dc2626]/85',
        ray: 'from-[#fed7aa]/0 via-[#f97316]/95 to-white',
        confetti: ['#f59e0b', '#dc2626', '#2f6b3e', '#fef3c7'],
      };
    case 'bohemia':
      return {
        halo: 'radial-gradient(circle, rgba(132,204,22,0.3) 0%, rgba(28,68,156,0.22) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(247,254,231,0.94) 0%, rgba(59,140,82,0.5) 38%, rgba(28,68,156,0) 72%)',
        ringA: 'border-[#a3e635]/92',
        ringB: 'border-[#2563eb]/85',
        ray: 'from-[#d9f99d]/0 via-[#22c55e]/95 to-white',
        confetti: ['#84cc16', '#dc2626', '#2563eb', '#f7fee7'],
      };
    default:
      return {
        halo: 'radial-gradient(circle, rgba(243,220,138,0.28) 0%, rgba(200,30,43,0.18) 44%, transparent 72%)',
        flash:
          'radial-gradient(circle, rgba(255,250,225,0.85) 0%, rgba(243,210,110,0.42) 38%, rgba(200,30,43,0) 72%)',
        ringA: 'border-[#f3dc8a]/85',
        ringB: 'border-[#e0313f]/75',
        ray: 'from-[#f3dc8a]/0 via-[#f3dc8a]/90 to-white',
        confetti: ['#f3dc8a', '#e0313f', '#fff8ec', '#d4af37'],
      };
  }
}

export function BoosterStage({
  allCards,
  ww2Cards,
  ww2CoverCard,
  modernCards,
  modernCoverCard,
  xmasCards,
  xmasCoverCard,
  unlockedIds,
  counts,
  coins,
  candyCanes,
  boosterPrice,
  xmasBoosterPrice,
  canClaimBonus,
  soundEnabled,
  packsOpened,
  onPurchaseBooster,
  onPurchaseChristmasBooster,
  onCardPulled,
  onSellCard,
  onClaimBonus,
  onOpenMarket,
  onOpenCandyEarn,
  onOpenAlbum,
  onOpenInspector,
  initialPack,
}: BoosterStageProps) {
  const [stage, setStage] = useState<StageState>('SEALED');
  const [selectedPack, setSelectedPack] = useState<'ww2' | 'modern' | 'christmas'>(
    initialPack ?? 'ww2'
  );
  useEffect(() => {
    if (initialPack) {
      setSelectedPack(initialPack);
    }
  }, [initialPack]);
  const isChristmasPack = selectedPack === 'christmas';
  const activeSetCards = isChristmasPack
    ? xmasCards
    : selectedPack === 'modern'
      ? modernCards
      : ww2Cards;
  const activeCoverCard = isChristmasPack
    ? xmasCoverCard
    : selectedPack === 'modern'
      ? modernCoverCard
      : ww2CoverCard;
  const activeSeriesLabel = isChristmasPack
    ? 'Edycja Limitowana'
    : selectedPack === 'modern'
      ? 'Seria Druga'
      : 'Seria Pierwsza';
  const activePrice = isChristmasPack ? xmasBoosterPrice : boosterPrice;
  const activeBalance = isChristmasPack ? candyCanes : coins;
  const activeCurrencyPlural = isChristmasPack ? 'lasek cukrowych' : 'monet';
  const [packCards, setPackCards] = useState<PulledSlot[]>([{ card: ww2CoverCard, isNew: false }]);
  const [isGodPack, setIsGodPack] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealedIndices, setRevealedIndices] = useState<number[]>([]);
  const [soldIndices, setSoldIndices] = useState<number[]>([]);
  const [cardFlipped, setCardFlipped] = useState(true);
  const [burstKey, setBurstKey] = useState(0);
  const [autoRipTrigger, setAutoRipTrigger] = useState(0);
  const [impactShake, setImpactShake] = useState(false);
  const [heroPunch, setHeroPunch] = useState(false);
  const [insufficientNotice, setInsufficientNotice] = useState(false);
  const timersRef = useRef<number[]>([]);
  const purchasingRef = useRef(false);

  const activeSlot = packCards[currentIndex] ?? packCards[0];
  const pulledCard = activeSlot.card;
  const isPulledNonSellable = Boolean(pulledCard.nonSellable);
  const isNewPull = activeSlot.isNew;
  const isCurrentSold = soldIndices.includes(currentIndex);
  const hasNextCard = currentIndex < packCards.length - 1;
  const remainingCount = Math.max(0, packCards.length - currentIndex - 1);

  const canAffordBooster = activeBalance >= activePrice;
  const pulledSellPrice = getCardMarketPrice(pulledCard).sell;
  const pulledOwnedCount = counts[pulledCard.id] ?? 0;

  const newCardsInPack = packCards.filter((s) => s.isNew).length;
  const fullArtsInPack = packCards.filter((s) => s.card.isFullArt && !s.card.isMythic).length;
  const mythicsInPack = packCards.filter((s) => s.card.isMythic).length;

  const packTotalSellValue = packCards.reduce(
    (sum, slot) => sum + (slot.card.nonSellable ? 0 : getCardMarketPrice(slot.card).sell),
    0
  );
  const packHasNonSellable = packCards.some((s) => Boolean(s.card.nonSellable));
  const unsoldDuplicateIndices = packCards
    .map((slot, idx) => ({ slot, idx }))
    .filter(
      ({ slot, idx }) =>
        !slot.card.nonSellable &&
        !slot.isNew &&
        !soldIndices.includes(idx) &&
        (counts[slot.card.id] ?? 0) > 0
    )
    .map(({ idx }) => idx);
  const unsoldDuplicateValue = unsoldDuplicateIndices.reduce(
    (sum, idx) => sum + getCardMarketPrice(packCards[idx].card).sell,
    0
  );
  const completionPct =
    allCards.length > 0 ? Math.round((unlockedIds.length / allCards.length) * 100) : 0;
  const activeSetUnlockedCount = activeSetCards.filter((c) => unlockedIds.includes(c.id)).length;

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const handleBlockedAttempt = useCallback(() => {
    playSoftClick(soundEnabled);
    setInsufficientNotice(true);
    setImpactShake(true);
    const t = window.setTimeout(() => setImpactShake(false), 360);
    timersRef.current.push(t);
  }, [soundEnabled]);

  const handleTearTick = useCallback(
    (progress: number) => {
      playTearTick(soundEnabled, progress);
    },
    [soundEnabled]
  );

  const handleTearComplete = useCallback(async () => {
    if (stage !== 'SEALED' || purchasingRef.current) return;
    purchasingRef.current = true;
    const { slots: drawnSlots, isGodPack: rolledGodPack } = pickPackCards(
      activeSetCards,
      unlockedIds,
      CARDS_PER_BOOSTER
    );
    try {
      const ids = drawnSlots.map((s) => s.card.id);
      const ok = isChristmasPack
        ? await onPurchaseChristmasBooster(ids)
        : await onPurchaseBooster(ids);
      if (!ok) {
        handleBlockedAttempt();
        return;
      }
    } catch {
      handleBlockedAttempt();
      return;
    } finally {
      purchasingRef.current = false;
    }

    clearTimers();
    setInsufficientNotice(false);
    setPackCards(drawnSlots);
    setIsGodPack(rolledGodPack);
    setCurrentIndex(0);
    setRevealedIndices([]);
    setSoldIndices([]);

    setStage('TEARING');
    setBurstKey((k) => k + 1);
    setImpactShake(true);
    playPackTear(soundEnabled);

    const tShakeEnd = window.setTimeout(() => {
      setImpactShake(false);
    }, 380);

    const tSlide = window.setTimeout(() => {
      playCardSlide(soundEnabled);
    }, 240);

    const tReveal = window.setTimeout(() => {
      setStage('REVEAL');
      setCardFlipped(true);
    }, 1360);

    timersRef.current.push(tShakeEnd, tSlide, tReveal);
  }, [
    stage,
    soundEnabled,
    activeSetCards,
    unlockedIds,
    isChristmasPack,
    onPurchaseBooster,
    onPurchaseChristmasBooster,
    handleBlockedAttempt,
  ]);

  const triggerButtonOpen = useCallback(() => {
    if (stage !== 'SEALED') return;
    if (!canAffordBooster) {
      handleBlockedAttempt();
      return;
    }
    setInsufficientNotice(false);
    setAutoRipTrigger((n) => n + 1);
  }, [stage, canAffordBooster, handleBlockedAttempt]);

  const revealSlot = useCallback((idx: number) => {
    const slot = packCards[idx];
    if (!slot) return;
    setCardFlipped(false);
    setStage('INSPECT');
    setBurstKey((k) => k + 1);
    setHeroPunch(true);
    setImpactShake(true);
    setRevealedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
    if (slot.card.isFullArt) {
      playFullArtReveal(soundEnabled);
    } else {
      playHoloReveal(soundEnabled);
    }
    onCardPulled(slot.card.id);

    const t1 = window.setTimeout(() => setImpactShake(false), 360);
    const t2 = window.setTimeout(() => setHeroPunch(false), 900);
    timersRef.current.push(t1, t2);
  }, [packCards, soundEnabled, onCardPulled]);

  const handleRevealFlip = useCallback(() => {
    if (stage === 'REVEAL') {
      revealSlot(currentIndex);
      return;
    }

    if (stage === 'INSPECT') {
      playCardFlip(soundEnabled);
      setCardFlipped((prev) => !prev);
    }
  }, [stage, revealSlot, currentIndex, soundEnabled]);

  const handleNextCard = () => {
    clearTimers();
    setHeroPunch(false);
    setImpactShake(false);

    if (hasNextCard) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      if (revealedIndices.includes(nextIdx)) {
        playSoftClick(soundEnabled);
        setCardFlipped(false);
        setStage('INSPECT');
      } else {
        playCardSlide(soundEnabled);
        setCardFlipped(true);
        setStage('REVEAL');
      }
      return;
    }

    playSoftClick(soundEnabled);
    setStage('SUMMARY');
  };

  const handleJumpToSlot = (idx: number) => {
    if (idx === currentIndex || idx < 0 || idx >= packCards.length) return;
    // Allow jumping to already revealed slots or the very next card
    const maxAllowed = Math.max(...revealedIndices, -1) + 1;
    if (idx > maxAllowed) return;
    clearTimers();
    setHeroPunch(false);
    setImpactShake(false);
    setCurrentIndex(idx);
    if (revealedIndices.includes(idx)) {
      playSoftClick(soundEnabled);
      setCardFlipped(false);
      setStage('INSPECT');
    } else {
      playCardSlide(soundEnabled);
      setCardFlipped(true);
      setStage('REVEAL');
    }
  };

  const handleRevealAll = () => {
    clearTimers();
    setHeroPunch(false);
    setImpactShake(false);
    setRevealedIndices(packCards.map((_, i) => i));
    playHoloReveal(soundEnabled);
    setStage('SUMMARY');
  };

  const handleResetPack = () => {
    clearTimers();
    playSoftClick(soundEnabled);
    setAutoRipTrigger(0);
    setHeroPunch(false);
    setImpactShake(false);
    setSoldIndices([]);
    setRevealedIndices([]);
    setIsGodPack(false);
    setCurrentIndex(0);
    setCardFlipped(true);
    setStage('SEALED');
  };

  const handleQuickSellSlot = (idx: number) => {
    const slot = packCards[idx];
    if (!slot || slot.card.nonSellable || soldIndices.includes(idx)) return;
    if ((counts[slot.card.id] ?? 0) <= 0) return;
    const price = getCardMarketPrice(slot.card).sell;
    onSellCard(slot.card, price);
    setSoldIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  };

  const handleSellPackDuplicates = () => {
    if (unsoldDuplicateIndices.length === 0) return;
    const soldNow: number[] = [];
    for (const idx of unsoldDuplicateIndices) {
      const slot = packCards[idx];
      if (!slot || slot.card.nonSellable) continue;
      onSellCard(slot.card, getCardMarketPrice(slot.card).sell);
      soldNow.push(idx);
    }
    if (soldNow.length > 0) {
      setSoldIndices((prev) => [...new Set([...prev, ...soldNow])]);
    }
  };

  // Tactile keyboard shortcuts: Space / Enter / ArrowRight
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(target.tagName)) {
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if (stage === 'SEALED') {
          e.preventDefault();
          triggerButtonOpen();
        } else if (stage === 'REVEAL') {
          e.preventDefault();
          handleRevealFlip();
        } else if (stage === 'INSPECT') {
          e.preventDefault();
          handleNextCard();
        } else if (stage === 'SUMMARY') {
          e.preventDefault();
          handleResetPack();
        }
      } else if (e.key === 'ArrowRight' && stage === 'INSPECT') {
        e.preventDefault();
        handleNextCard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const showRevealBurst = stage === 'INSPECT' && !cardFlipped && heroPunch;
  const isFullArtReveal = Boolean(pulledCard.isFullArt);
  const colors = getRevealColors(pulledCard);

  return (
    <section
      className={`animate-view-enter relative mx-auto flex w-full flex-1 flex-col items-center justify-center overflow-hidden px-4 sm:px-5 py-8 sm:py-12 ${
        stage === 'SUMMARY' ? 'max-w-[1280px]' : 'max-w-[1160px]'
      }`}
    >
      {/* Subtle ambient golden dust motes drifting across the collector tabletop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {AMBIENT_MOTES.map((m) => (
          <span
            key={m.id}
            className="animate-mote absolute rounded-full bg-[#f3dc8a]"
            style={
              {
                left: m.left,
                top: m.top,
                width: `${m.size}px`,
                height: `${m.size}px`,
                '--mx': m.mx,
                '--my': m.my,
                '--md': m.md,
                '--mdelay': m.mdelay,
                boxShadow: '0 0 8px rgba(243,220,138,0.65)',
              } as CSSProperties
            }
          />
        ))}
      </div>
      {/* Booster pack switcher when browsing sealed packs */}
      {stage === 'SEALED' && (
        <div
          className="relative z-10 mb-5 inline-flex flex-wrap items-center justify-center gap-1 rounded-lg border border-white/10 bg-[#151820]/90 p-1"
          role="tablist"
          aria-label="Wybierz booster"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedPack === 'ww2'}
            onClick={() => {
              playSoftClick(soundEnabled);
              setSelectedPack('ww2');
              setAutoRipTrigger(0);
              setInsufficientNotice(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedPack === 'ww2'
                ? 'bg-[#c81e2b] text-white shadow-sm'
                : 'text-[#b8b1a6] hover:text-white'
            }`}
          >
            <span>{ww2CoverCard.setName}</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">({ww2Cards.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectedPack === 'modern'}
            onClick={() => {
              playSoftClick(soundEnabled);
              setSelectedPack('modern');
              setAutoRipTrigger(0);
              setInsufficientNotice(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedPack === 'modern'
                ? 'bg-[#2a4578] text-[#f3dc8a] shadow-sm'
                : 'text-[#b8b1a6] hover:text-white'
            }`}
          >
            <span>{modernCoverCard.setName}</span>
            <span className="font-mono text-[10px] opacity-80 tabular-nums">({modernCards.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectedPack === 'christmas'}
            onClick={() => {
              playSoftClick(soundEnabled);
              setSelectedPack('christmas');
              setAutoRipTrigger(0);
              setInsufficientNotice(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedPack === 'christmas'
                ? 'bg-gradient-to-r from-[#166534] to-[#991b1b] text-[#fff6d6] shadow-sm ring-1 ring-[#f3dc8a]/35'
                : 'text-[#b8b1a6] hover:text-white'
            }`}
          >
            <Snowflake className="h-3.5 w-3.5 text-[#f3dc8a]" />
            <span>{xmasCoverCard.setName}</span>
            <span className="font-mono text-[10px] opacity-85 tabular-nums">({xmasCards.length})</span>
          </button>
        </div>
      )}

      {/* Quiet Heading */}
      <div className="mb-6 sm:mb-8 text-center max-w-2xl">
        <p
          className={`text-xs font-medium tracking-wider tabular-nums ${
            isGodPack && (revealedIndices.length > 0 || stage === 'SUMMARY')
              ? 'text-[#fff0a8]'
              : 'text-[#f3dc8a]/90'
          }`}
        >
          {stage === 'SEALED' || stage === 'TEARING'
            ? `${activeSeriesLabel} · ${CARDS_PER_BOOSTER} kart · ${formatCoins(activePrice)} ${activeCurrencyPlural}${isChristmasPack ? ' · Karty niesprzedawalne' : ''}`
            : stage === 'SUMMARY'
              ? isGodPack
                ? `★ GOD PACK · ${newCardsInPack} ${
                    newCardsInPack === 1
                      ? 'nowa karta'
                      : newCardsInPack >= 2 && newCardsInPack <= 4
                        ? 'nowe karty'
                        : 'nowych kart'
                  } · Same Full Arty`
                : `Podsumowanie paczki · ${newCardsInPack} ${
                    newCardsInPack === 1
                      ? 'nowa karta'
                      : newCardsInPack >= 2 && newCardsInPack <= 4
                        ? 'nowe karty'
                        : 'nowych kart'
                  }${mythicsInPack > 0 ? ` · ${mythicsInPack}✦ Mityczny` : ''}${fullArtsInPack > 0 ? ` · ${fullArtsInPack}★ Full Art` : ''}`
              : stage === 'INSPECT' && pulledCard.isMythic
                ? `${isGodPack ? '★ GOD PACK · ' : '✦ '}Mityczny Full Art · Karta ${currentIndex + 1} z ${packCards.length}${
                    isNewPull ? ' · Nowa karta' : ` · Duplikat (${pulledOwnedCount} szt.)`
                  }`
                : stage === 'INSPECT' && isFullArtReveal
                ? `${isGodPack ? '★ GOD PACK · ' : '★ '}Rzadka Full Art · Karta ${currentIndex + 1} z ${packCards.length}${
                    isNewPull ? ' · Nowa karta' : ` · Duplikat (${pulledOwnedCount} szt.)`
                  }`
                : stage === 'INSPECT' && isNewPull
                  ? `Nowa karta · Karta ${currentIndex + 1} z ${packCards.length}`
                  : stage === 'INSPECT'
                    ? `Duplikat (${pulledOwnedCount} szt.) · Karta ${currentIndex + 1} z ${packCards.length}`
                    : isGodPack && revealedIndices.length > 0
                      ? `★ GOD PACK · Karta ${currentIndex + 1} z ${packCards.length}`
                      : `${pulledCard.setName} · Karta ${currentIndex + 1} z ${packCards.length}`}
        </p>
        <h1
          className={`font-display mt-1.5 text-[clamp(2rem,4vw,3.1rem)] font-bold tracking-tight leading-[1.08] text-balance ${
            isGodPack && (stage === 'SUMMARY' || revealedIndices.length > 0)
              ? 'bg-gradient-to-r from-[#fff6c7] via-[#f3c65b] to-[#d4a4ff] bg-clip-text text-transparent'
              : 'text-[#f7f2e8]'
          }`}
        >
          {stage === 'SEALED' || stage === 'TEARING'
            ? activeCoverCard.setName
            : stage === 'SUMMARY'
              ? isGodPack
                ? `GOD PACK! ${packCards.length}× Full Art`
                : `Trafiono ${packCards.length} kart!`
              : stage === 'REVEAL'
                ? `Odsłoń kartę ${currentIndex + 1} z ${packCards.length}`
                : `${pulledCard.name} · ${pulledCard.number}/${pulledCard.setTotal}`}
        </h1>
        <p className="mt-2 text-sm text-[#c4bdb2]">
          {stage === 'SEALED'
            ? canAffordBooster
              ? isChristmasPack
                ? `Edycja limitowana za laski cukrowe! Karty z tego boostera są pamiątkowe i nie można ich sprzedawać.`
                : `Przeciągnij pasek u góry opakowania w prawo albo kliknij przycisk, aby otworzyć booster z ${CARDS_PER_BOOSTER} kartami.`
              : isChristmasPack
                ? `Brakuje Ci ${formatCoins(activePrice - activeBalance)} lasek cukrowych. Odbieraj codzienną nagrodę, aby zdobyć +50 lasek dziennie.`
                : `Brakuje Ci ${formatCoins(activePrice - activeBalance)} monet na kolejny booster. Sprzedaj karty na rynku, aby zdobyć środki.`
            : stage === 'TEARING'
              ? 'Plik 5 kart wysuwa się z opakowania...'
              : stage === 'SUMMARY'
                ? isGodPack
                  ? 'Niezwykłe trafienie — każda karta w tej paczce to rzadki Full Art! Kliknij dowolną, aby obejrzeć ją bliżej.'
                  : packHasNonSellable
                    ? 'Karty świąteczne trafiają prosto do Twojej kolekcji na stałe — nie można ich sprzedać ani wystawić na rynek.'
                    : 'Kliknij dowolną kartę, aby obejrzeć ją w powiększeniu, albo sprzedaj wybrane sztuki za monety.'
                : stage === 'REVEAL'
                  ? isGodPack && revealedIndices.length > 0
                    ? 'Wszystkie karty w tym boosterze to rzadkie Full Arty — odsłoń kolejną!'
                    : 'Kliknij kartę lub przycisk poniżej, aby odwrócić ją i zobaczyć efekt holograficzny.'
                  : hasNextCard
                    ? isGodPack
                      ? 'Trafiłeś God Packa — każda kolejna karta w paczce też będzie Full Artem!'
                      : 'Obejrzyj kartę albo przejdź do kolejnej w paczce — najlepsze karty kryją się na końcu.'
                    : 'To ostatnia karta z tego boostera. Przejdź do podsumowania wszystkich 5 trafień.'}
        </p>
      </div>

      {/* 5-card progress slots while flipping through a booster */}
      {(stage === 'REVEAL' || stage === 'INSPECT') && (
        <div
          className="mb-5 flex items-center justify-center gap-2"
          aria-label="Postęp otwierania boostera"
        >
          {packCards.map((slot, idx) => {
            const isRevealed = revealedIndices.includes(idx);
            const isActive = idx === currentIndex;
            const maxAllowed = Math.max(...revealedIndices, -1) + 1;
            const canClick = idx <= maxAllowed && idx !== currentIndex;
            const isSlotMythic = isRevealed && Boolean(slot.card.isMythic);
            const isSlotFullArt = isRevealed && Boolean(slot.card.isFullArt) && !isSlotMythic;
            return (
              <button
                key={`${slot.card.id}-${idx}`}
                type="button"
                disabled={!canClick}
                onClick={() => handleJumpToSlot(idx)}
                className={`inline-flex h-8 min-w-[38px] items-center justify-center gap-1 rounded-md border px-2 text-xs font-mono font-bold transition-all tabular-nums ${
                  isActive
                    ? isSlotMythic
                      ? 'border-fuchsia-300 bg-fuchsia-500/25 text-fuchsia-100 shadow-[0_0_18px_-4px_rgba(192,132,252,0.8)] scale-105'
                      : 'border-[#f3dc8a] bg-[#f3dc8a]/20 text-[#f7e7aa] shadow-[0_0_16px_-4px_rgba(243,220,138,0.6)] scale-105'
                    : isSlotMythic
                      ? 'border-fuchsia-300/65 bg-fuchsia-500/20 text-fuchsia-200 hover:bg-fuchsia-500/30'
                      : isSlotFullArt
                        ? 'border-amber-300/60 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                        : isRevealed && slot.isNew
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                          : isRevealed
                            ? 'border-white/18 bg-white/8 text-[#d9d2c7] hover:bg-white/14'
                            : 'border-white/10 bg-[#14171f] text-[#6d685f]'
                } ${canClick ? 'cursor-pointer' : 'cursor-default'}`}
                title={
                  isRevealed
                    ? `${slot.card.name}${slot.card.isMythic ? ' (Mityczny Full Art)' : slot.card.isFullArt ? ' (Full Art)' : ''}`
                    : `Karta ${idx + 1}`
                }
              >
                {isSlotMythic || isSlotFullArt ? (
                  <Sparkles className="h-3 w-3" />
                ) : isRevealed && slot.isNew ? (
                  <Check className="h-3 w-3" />
                ) : null}
                <span>{idx + 1}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Focal Arena */}
      {stage === 'SUMMARY' ? (
        <div className="relative flex w-full flex-wrap items-stretch justify-center gap-5 py-2">
          {isGodPack && (
            <div
              className="pointer-events-none absolute -inset-x-8 -inset-y-6 -z-10 rounded-3xl opacity-80 blur-2xl"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(255,222,128,0.28) 0%, rgba(190,145,255,0.18) 48%, transparent 78%)',
              }}
              aria-hidden="true"
            />
          )}
          {packCards.map((slot, idx) => {
            const price = getCardMarketPrice(slot.card).sell;
            const sold = soldIndices.includes(idx);
            const ownedCount = counts[slot.card.id] ?? 0;
            return (
              <div
                key={`${slot.card.id}-${idx}`}
                className="flex flex-col items-center gap-2.5"
              >
                <div className="flex w-[220px] items-center justify-between px-1 text-[11px] font-semibold">
                  <span
                    className={
                      slot.card.isMythic
                        ? 'text-fuchsia-200'
                        : slot.card.isFullArt
                          ? 'text-[#f3dc8a]'
                          : slot.isNew
                            ? 'text-emerald-300'
                            : 'text-[#a39d94]'
                    }
                  >
                    {slot.card.isMythic
                      ? `✦ Mityczny${slot.isNew ? ' · Nowa' : ''}`
                      : slot.card.isFullArt
                        ? `★ Full Art${slot.isNew ? ' · Nowa' : ''}`
                        : slot.isNew
                          ? 'Nowa karta'
                          : 'Duplikat'}
                  </span>
                  <span className="font-mono text-[#9c968d] tabular-nums">
                    #{slot.card.number}
                  </span>
                </div>

                <div className={sold ? 'opacity-50 transition-opacity' : ''}>
                  <PolandCard
                    card={slot.card}
                    size="sm"
                    onClick={() => {
                      playSoftClick(soundEnabled);
                      onOpenInspector(slot.card.id);
                    }}
                  />
                </div>

                {slot.card.nonSellable ? (
                  <div className="inline-flex h-9 w-[220px] items-center justify-center gap-1.5 rounded-lg border border-amber-300/25 bg-[#1b1a16]/90 text-xs font-semibold text-[#f3dc8a]/90">
                    <Lock className="h-3.5 w-3.5" />
                    Niesprzedawalna
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={sold || ownedCount <= 0}
                    onClick={() => handleQuickSellSlot(idx)}
                    className={`inline-flex h-9 w-[220px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors tabular-nums ${
                      sold || ownedCount <= 0
                        ? 'border-white/10 bg-[#171b24] text-[#7c766d] cursor-not-allowed'
                        : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer'
                    }`}
                  >
                    <Tag className="h-3.5 w-3.5" />
                    {sold ? `Sprzedano · +${formatCoins(price)}` : `Sprzedaj · +${formatCoins(price)}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className={`relative flex min-h-[470px] sm:min-h-[520px] w-full items-center justify-center ${
            impactShake ? 'animate-stage-impact' : ''
          }`}
        >
          {/* Spotlight & breathing halo behind active item */}
          <div
            className={`pointer-events-none absolute h-[380px] w-[380px] sm:h-[460px] sm:w-[460px] rounded-full transition-opacity duration-500 ${
              stage === 'REVEAL' ? 'animate-halo-breath' : ''
            }`}
            style={{
              background:
                stage === 'INSPECT' && !cardFlipped
                  ? colors.halo
                  : stage === 'REVEAL'
                    ? 'radial-gradient(circle, rgba(243,220,138,0.34) 0%, rgba(200,30,43,0.22) 45%, transparent 74%)'
                    : isChristmasPack
                      ? 'radial-gradient(circle, rgba(29,138,88,0.28) 0%, rgba(168,28,44,0.18) 46%, rgba(20,24,20,0) 70%)'
                      : selectedPack === 'modern'
                        ? 'radial-gradient(circle, rgba(66,112,196,0.26) 0%, rgba(20,24,34,0) 68%)'
                        : 'radial-gradient(circle, rgba(200,30,43,0.22) 0%, rgba(20,22,30,0) 68%)',
            }}
          />

          {/* Radial flash pulse when tearing pops OR card reveals */}
          {(stage === 'TEARING' || showRevealBurst) && burstKey > 0 && (
            <div
              key={`flash-${burstKey}`}
              className="animate-radial-flash pointer-events-none absolute h-[320px] w-[320px] rounded-full"
              style={{
                background: showRevealBurst
                  ? colors.flash
                  : 'radial-gradient(circle, rgba(255,250,225,0.85) 0%, rgba(243,210,110,0.42) 38%, rgba(200,30,43,0) 72%)',
              }}
              aria-hidden="true"
            />
          )}

          {/* Upward fan sparks when foil strip snaps open */}
          {stage === 'TEARING' && burstKey > 0 && (
            <div
              key={`tear-sparks-${burstKey}`}
              className="pointer-events-none absolute top-[18%] left-1/2 z-50 -translate-x-1/2"
              aria-hidden="true"
            >
              {TEAR_SPARKS.map((sp) => (
                <span
                  key={sp.id}
                  className="animate-confetti absolute rounded-full"
                  style={
                    {
                      width: sp.size,
                      height: sp.size,
                      backgroundColor: sp.color,
                      '--sx': sp.sx,
                      '--sy': sp.sy,
                      '--rot': sp.rot,
                      boxShadow: `0 0 12px ${sp.color}`,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Full dramatic double shockwave + 16 rays + 28 foil confetti shards on card flip reveal */}
          {showRevealBurst && burstKey > 0 && (
            <div
              key={`reveal-burst-${burstKey}`}
              className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-visible"
              aria-hidden="true"
            >
              <div
                className={`animate-reveal-ring absolute h-[340px] w-[340px] rounded-full border-2 ${colors.ringA}`}
              />
              <div
                className={`animate-reveal-ring-delayed absolute h-[320px] w-[320px] rounded-full border ${colors.ringB}`}
              />
              {RAYS.map((angle) => (
                <div
                  key={angle}
                  className={`animate-burst-ray absolute h-[165px] w-[3px] origin-bottom rounded-full bg-gradient-to-t ${colors.ray}`}
                  style={{ '--ray-angle': angle } as CSSProperties}
                />
              ))}
              {CONFETTI_BASE.map((c, idx) => {
                const color = colors.confetti[idx % colors.confetti.length];
                return (
                  <span
                    key={c.id}
                    className="animate-confetti absolute"
                    style={
                      {
                        width: c.width,
                        height: c.height,
                        borderRadius: c.radius,
                        backgroundColor: color,
                        '--sx': c.sx,
                        '--sy': c.sy,
                        '--rot': c.rot,
                        boxShadow: `0 0 10px ${color}`,
                      } as CSSProperties
                    }
                  />
                );
              })}
            </div>
          )}

          {/* Active interactive piece */}
          {(stage === 'SEALED' || stage === 'TEARING') && (
            <BoosterPack
              card={activeCoverCard}
              setCount={activeSetCards.length}
              packSize={CARDS_PER_BOOSTER}
              variant={selectedPack}
              seriesLabel={activeSeriesLabel}
              currencyShortLabel={isChristmasPack ? 'Brak lasek' : 'Brak monet'}
              blockedTooltip={
                isChristmasPack
                  ? 'Brakuje lasek cukrowych na ten booster'
                  : 'Brakuje monet na ten booster'
              }
              isTearing={stage === 'TEARING'}
              autoRipTrigger={autoRipTrigger}
              canOpen={canAffordBooster}
              onTearComplete={handleTearComplete}
              onBlockedAttempt={handleBlockedAttempt}
              onRustle={() => playFoilRustle(soundEnabled)}
              onTearTick={handleTearTick}
            />
          )}

          {(stage === 'REVEAL' || stage === 'INSPECT') && (
            <div className={`relative isolate ${heroPunch ? 'animate-hero-punch' : ''}`}>
              {/* Stacked face-down cards remaining behind the active card */}
              {remainingCount > 0 && (
                <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
                  {Array.from({ length: Math.min(remainingCount, 3) }).map((_, layerIdx) => {
                    const depth = Math.min(remainingCount, 3) - layerIdx;
                    return (
                      <div
                        key={depth}
                        className="absolute inset-0 rounded-[18px] opacity-85 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] transition-transform duration-300"
                        style={{
                          transform: `translate(${depth * 10}px, ${depth * -4}px) rotate(${depth * 2.2}deg)`,
                          zIndex: 5 - depth,
                        }}
                      >
                        <CardBackEmblem />
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="relative z-10">
                <PolandCard
                  key={`active-card-${currentIndex}`}
                  card={pulledCard}
                  flipped={cardFlipped}
                  size="lg"
                  onClick={handleRevealFlip}
                />
              </div>

              {/* Diagonal rainbow/white holographic flash sweep on card reveal */}
              {showRevealBurst && (
                <div
                  key={`sweep-${burstKey}`}
                  className="pointer-events-none absolute inset-0 z-50 overflow-hidden rounded-[18px]"
                  aria-hidden="true"
                >
                  <div className="animate-holo-sweep h-[180%] w-[52%] -translate-y-[22%] bg-gradient-to-r from-transparent via-white/75 to-transparent" />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Insufficient balance inline warning */}
      {stage === 'SEALED' && insufficientNotice && !canAffordBooster && (
        <p className="mt-3 text-xs font-medium text-[#ff9b9b] tabular-nums">
          Potrzebujesz {formatCoins(activePrice)} {activeCurrencyPlural}, a masz {formatCoins(activeBalance)}.
        </p>
      )}

      {/* Action Controls below Stage */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        {stage === 'SEALED' && (
          <>
            <button
              type="button"
              disabled={!canAffordBooster}
              onClick={triggerButtonOpen}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold transition-all duration-150 whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] ${
                canAffordBooster
                  ? isChristmasPack
                    ? 'bg-gradient-to-r from-[#166534] to-[#991b1b] text-[#fffaf0] shadow-[0_10px_28px_-8px_rgba(22,101,52,0.7)] ring-1 ring-[#f3dc8a]/35 hover:brightness-110 active:scale-[0.98] cursor-pointer'
                    : selectedPack === 'modern'
                      ? 'bg-[#2a4578] text-[#fffaf5] shadow-[0_10px_28px_-8px_rgba(42,69,120,0.7)] hover:bg-[#345594] active:scale-[0.98] cursor-pointer'
                      : 'bg-[#c81e2b] text-[#fffaf5] shadow-[0_10px_28px_-8px_rgba(200,30,43,0.65)] hover:bg-[#dc2634] active:scale-[0.98] cursor-pointer'
                  : 'border border-white/12 bg-[#1c202a] text-[#7c766d] cursor-not-allowed'
              }`}
            >
              <PackageOpen className="h-4 w-4" />
              Kup booster ({CARDS_PER_BOOSTER} kart) · {formatCoins(activePrice)}
              {isChristmasPack ? (
                <CandyCane className="h-4 w-4 text-rose-200" />
              ) : (
                <Coins className="h-3.5 w-3.5 text-[#f3dc8a]" />
              )}
            </button>

            {isChristmasPack && (
              <button
                type="button"
                onClick={() => {
                  playSoftClick(soundEnabled);
                  onOpenCandyEarn();
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-rose-400/45 bg-[#241418] px-5 py-2.5 text-sm font-semibold text-rose-100 transition-colors hover:bg-[#31191f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CandyCane className="h-4 w-4 text-rose-300" />
                Zdobądź laski
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                playSoftClick(soundEnabled);
                onOpenMarket();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#f3dc8a]/35 bg-[#181c26] px-5 py-2.5 text-sm font-semibold text-[#f3dc8a] transition-colors hover:bg-[#f3dc8a]/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Store className="h-4 w-4" />
              Rynek kart
            </button>

            {canClaimBonus && !isChristmasPack && (
              <button
                type="button"
                onClick={onClaimBonus}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-5 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <Coins className="h-4 w-4" />
                Odbierz premię · +{formatCoins(RESCUE_COINS)}
              </button>
            )}
          </>
        )}

        {stage === 'REVEAL' && (
          <>
            <button
              type="button"
              onClick={handleRevealFlip}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#d4af37] px-6 py-2.5 text-sm font-bold text-[#17120c] shadow-[0_10px_28px_-8px_rgba(212,175,55,0.55)] transition-all duration-150 hover:bg-[#e5c24f] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <RotateCw className="h-4 w-4" />
              Odsłoń kartę ({currentIndex + 1}/{packCards.length})
            </button>
            <button
              type="button"
              onClick={handleRevealAll}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#1b1f29] px-4 py-2.5 text-sm font-medium text-[#e5dfd5] transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Odsłoń wszystkie
            </button>
          </>
        )}

        {stage === 'INSPECT' && (
          <>
            <button
              type="button"
              onClick={handleNextCard}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#d4af37] px-6 py-2.5 text-sm font-bold text-[#17120c] shadow-[0_10px_28px_-8px_rgba(212,175,55,0.55)] transition-all duration-150 hover:bg-[#e5c24f] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <span>
                {hasNextCard
                  ? `Następna karta (${currentIndex + 2}/${packCards.length})`
                  : 'Podsumowanie paczki'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRevealFlip}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#232732] px-4 py-2.5 text-sm font-semibold text-[#f5f0e7] border border-white/12 transition-colors duration-150 hover:bg-[#2e3342] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="h-4 w-4" />
              Obróć
            </button>
            {isPulledNonSellable ? (
              <span className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-300/25 bg-[#1b1a16]/90 px-4 py-2.5 text-sm font-semibold text-[#f3dc8a]/90 whitespace-nowrap shrink-0">
                <Lock className="h-4 w-4" />
                Niesprzedawalna
              </span>
            ) : (
              <button
                type="button"
                disabled={isCurrentSold || pulledOwnedCount <= 0}
                onClick={() => handleQuickSellSlot(currentIndex)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] ${
                  isCurrentSold || pulledOwnedCount <= 0
                    ? 'border border-white/10 bg-[#1a1f29] text-[#7c766d] cursor-not-allowed'
                    : 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer'
                }`}
              >
                <Tag className="h-4 w-4" />
                {isCurrentSold
                  ? `Sprzedano · +${formatCoins(pulledSellPrice)}`
                  : `Sprzedaj · +${formatCoins(pulledSellPrice)}`}
              </button>
            )}
            {hasNextCard && (
              <button
                type="button"
                onClick={handleRevealAll}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-transparent px-4 py-2.5 text-sm font-medium text-[#d9d2c7] transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Odsłoń wszystkie
              </button>
            )}
          </>
        )}

        {stage === 'SUMMARY' && (
          <>
            <button
              type="button"
              onClick={handleResetPack}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold text-[#fffaf5] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                isChristmasPack
                  ? 'bg-gradient-to-r from-[#166534] to-[#991b1b] shadow-[0_10px_24px_-8px_rgba(22,101,52,0.65)] ring-1 ring-[#f3dc8a]/35 hover:brightness-110 active:scale-[0.98]'
                  : 'bg-[#c81e2b] shadow-[0_10px_24px_-8px_rgba(200,30,43,0.55)] hover:bg-[#dc2634] active:scale-[0.98]'
              }`}
            >
              <PackageOpen className="h-4 w-4" />
              Kolejny booster · {formatCoins(activePrice)}
              {isChristmasPack ? <CandyCane className="h-4 w-4 text-rose-200" /> : null}
            </button>
            {unsoldDuplicateIndices.length > 0 && (
              <button
                type="button"
                onClick={handleSellPackDuplicates}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-5 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <Tag className="h-4 w-4" />
                Sprzedaj duplikaty ({unsoldDuplicateIndices.length}) · +{formatCoins(unsoldDuplicateValue)}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playSoftClick(soundEnabled);
                onOpenMarket();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#181c26] px-5 py-2.5 text-sm font-semibold text-[#e5dfd5] transition-colors hover:border-white/30 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Store className="h-4 w-4" />
              Rynek kart
            </button>
            <button
              type="button"
              onClick={() => {
                playSoftClick(soundEnabled);
                onOpenAlbum();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-transparent px-4 py-2.5 text-sm font-medium text-[#f3dc8a] border border-[#f3dc8a]/30 transition-colors duration-150 hover:bg-[#f3dc8a]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="h-4 w-4" />
              Kolekcja
            </button>
          </>
        )}
      </div>

      {/* Quiet unboxed metadata line + slim brass collection bar */}
      <div className="relative z-10 mt-6 flex flex-col items-center gap-2.5">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#9c968d] tabular-nums">
          <span>
            Saldo:{' '}
            {isChristmasPack
              ? `${formatCoins(candyCanes)} lasek cukrowych`
              : `${formatCoins(coins)} monet`}
          </span>
          <span aria-hidden="true">·</span>
          <span>Otwarte boostery: {packsOpened}</span>
          <span aria-hidden="true">·</span>
          <span>
            Seria: {activeSetUnlockedCount}/{activeSetCards.length} · Razem: {unlockedIds.length}/{allCards.length} ({completionPct}%)
          </span>
          {stage === 'SUMMARY' ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#f3dc8a]/90">
                {packHasNonSellable && packTotalSellValue === 0
                  ? 'Edycja pamiątkowa · Niesprzedawalna'
                  : `Wartość skupu paczki: ${formatCoins(packTotalSellValue)} monet`}
              </span>
            </>
          ) : (
            <>
              <span aria-hidden="true">·</span>
              <span>{CARDS_PER_BOOSTER} kart w paczce · 35% na Full Art w ostatniej karcie</span>
            </>
          )}
        </div>
        <div className="h-[3px] w-48 overflow-hidden rounded-full bg-white/8" aria-hidden="true">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#c81e2b] via-[#d4af37] to-[#f3dc8a] transition-all duration-500"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>
    </section>
  );
}
