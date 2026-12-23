import { useState, useEffect, useRef, useMemo } from 'react';
import { Volume2, VolumeX, Coins, Gift, LogIn, LogOut, CheckCircle2, CandyCane } from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  ALL_CARDS,
  WW2_CARDS,
  MODERN_CARDS,
  XMAS_CARDS,
  POLSKA_CARD,
  MODERN_USA_CARD,
  XMAS_POLSKA_CARD,
  type TradingCard,
} from './data/cards';
import {
  BOOSTER_PRICE,
  XMAS_BOOSTER_PRICE,
  STARTING_COINS,
  STARTING_CANDY_CANES,
  DAILY_REWARD_COINS,
  DAILY_REWARD_CANDY_CANES,
  CANDY_EXCHANGE_COIN_COST,
  CANDY_EXCHANGE_REWARD,
  CANDY_GAME_COOLDOWN_SEC,
  MAX_CANDY_GAME_REWARD,
  RESCUE_COINS,
  getCardMarketPrice,
  getTodayUtcString,
  formatCoins,
  sanitizeDisplayName,
} from './data/economy';
import {
  buyPlayerListingTx,
  cancelPlayerListingTx,
  claimDailyRewardTx,
  claimListingPayoutTx,
  createPlayerListingTx,
  ensureUserProfile,
  exchangeCoinsForCandyCanesTx,
  grantCandyGameRewardTx,
  openBoosterAtomicTx,
  openChristmasBoosterAtomicTx,
  shopBuyCardTx,
  shopSellCardTx,
  shopSellDuplicatesTx,
  subscribeActiveListings,
  subscribeMyListings,
  subscribeUserProfile,
  type MarketListingDoc,
  type UserProfileDoc,
} from './services/gameService';
import { BoosterStage } from './components/BoosterStage';
import { CardInspector } from './components/CardInspector';
import { CollectionAlbum } from './components/CollectionAlbum';
import { MarketView } from './components/MarketView';
import { CandyEarnView } from './components/CandyEarnView';
import { playSoftClick, playCoinChime, playDailyRewardChime } from './utils/sound';

type ViewMode = 'booster' | 'card' | 'collection' | 'market' | 'candy';

const STORAGE_KEY = 'countryhumans_tcg_state_v1';

interface SavedState {
  unlockedIds: string[];
  counts: Record<string, number>;
  coins: number;
  candyCanes: number;
  packsOpened: number;
  lastDailyClaimDay: string;
  soundEnabled: boolean;
}

function getDefaultState(): SavedState {
  return {
    unlockedIds: [],
    counts: {},
    coins: STARTING_COINS,
    candyCanes: STARTING_CANDY_CANES,
    packsOpened: 0,
    lastDailyClaimDay: '',
    soundEnabled: true,
  };
}

function syncUnlockedIds(counts: Record<string, number>): string[] {
  return ALL_CARDS.filter((card) => (counts[card.id] ?? 0) > 0).map((card) => card.id);
}

function loadSavedState(): SavedState {
  if (typeof window === 'undefined') {
    return getDefaultState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<SavedState> & { unlocked?: boolean };

    let unlockedIds: string[] = [];
    if (Array.isArray(parsed.unlockedIds)) {
      unlockedIds = parsed.unlockedIds.filter((id): id is string => typeof id === 'string');
    } else if (parsed.unlocked) {
      unlockedIds = [POLSKA_CARD.id];
    }

    const counts: Record<string, number> = {};
    if (parsed.counts && typeof parsed.counts === 'object') {
      for (const [key, val] of Object.entries(parsed.counts)) {
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          counts[key] = Math.floor(val);
        }
      }
    } else {
      for (const id of unlockedIds) {
        counts[id] = 1;
      }
    }

    const coins =
      typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
        ? Math.floor(parsed.coins)
        : STARTING_COINS;

    const candyCanes =
      typeof parsed.candyCanes === 'number' && Number.isFinite(parsed.candyCanes) && parsed.candyCanes >= 0
        ? Math.floor(parsed.candyCanes)
        : STARTING_CANDY_CANES;

    return {
      unlockedIds: syncUnlockedIds(counts),
      counts,
      coins,
      candyCanes,
      packsOpened: typeof parsed.packsOpened === 'number' ? parsed.packsOpened : 0,
      lastDailyClaimDay: typeof parsed.lastDailyClaimDay === 'string' ? parsed.lastDailyClaimDay : '',
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return getDefaultState();
  }
}

export default function App() {
  const [guestState, setGuestState] = useState<SavedState>(loadSavedState);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudProfile, setCloudProfile] = useState<UserProfileDoc | null>(null);
  const [activeListings, setActiveListings] = useState<MarketListingDoc[]>([]);
  const [myListings, setMyListings] = useState<MarketListingDoc[]>([]);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [guestCandyCooldownUntil, setGuestCandyCooldownUntil] = useState(0);
  const [preferredPack, setPreferredPack] = useState<'ww2' | 'modern' | 'christmas' | undefined>(
    undefined
  );

  const [view, setView] = useState<ViewMode>('booster');
  const [selectedCardId, setSelectedCardId] = useState<string>(POLSKA_CARD.id);
  const [toast, setToast] = useState<{ message: string; tone: 'gold' | 'green' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Persist guest/sound preferences locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(guestState));
    } catch {
      // Ignore storage quota errors
    }
  }, [guestState]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudProfile(null);
        setActiveListings([]);
        setMyListings([]);
      }
    });
    return unsub;
  }, []);

  // Ensure profile exists and subscribe to cloud profile + player market when signed in
  const uid = authUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !authUser) return;
    let cancelled = false;
    let unsubProfile: (() => void) | undefined;
    let unsubActive: (() => void) | undefined;
    let unsubMine: (() => void) | undefined;

    ensureUserProfile(authUser)
      .then((profile) => {
        if (cancelled) return;
        setCloudProfile(profile);
        unsubProfile = subscribeUserProfile(uid, setCloudProfile);
        unsubActive = subscribeActiveListings(setActiveListings);
        unsubMine = subscribeMyListings(uid, setMyListings);
      })
      .catch(() => {
        if (!cancelled) {
          showToast('Nie udało się wczytać konta z bazy.', 'gold');
        }
      });

    return () => {
      cancelled = true;
      unsubProfile?.();
      unsubActive?.();
      unsubMine?.();
    };
  }, [authReady, uid, authUser]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string, tone: 'gold' | 'green' = 'gold') => {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  };

  // Effective state source: Firestore when signed in, localStorage for guest mode
  const isSignedIn = Boolean(authUser && cloudProfile);
  const soundEnabled = guestState.soundEnabled;
  const effectiveCoins = isSignedIn ? (cloudProfile?.coins ?? 0) : guestState.coins;
  const effectiveCandyCanes = isSignedIn
    ? (cloudProfile?.candyCanes ?? 0)
    : guestState.candyCanes;
  const effectiveCounts = useMemo(
    () => (isSignedIn ? (cloudProfile?.counts ?? {}) : guestState.counts),
    [isSignedIn, cloudProfile, guestState.counts]
  );
  const effectiveUnlockedIds = useMemo(
    () => syncUnlockedIds(effectiveCounts),
    [effectiveCounts]
  );
  const effectivePacksOpened = isSignedIn
    ? (cloudProfile?.packsOpened ?? 0)
    : guestState.packsOpened;
  const effectiveLastDailyDay = isSignedIn
    ? (cloudProfile?.lastDailyClaimDay ?? '')
    : guestState.lastDailyClaimDay;

  const todayUtc = getTodayUtcString();
  const canClaimDaily = effectiveLastDailyDay !== todayUtc;

  const unclaimedPayoutCount = useMemo(
    () => myListings.filter((l) => l.status === 'sold' && !l.payoutClaimed).length,
    [myListings]
  );

  const totalOwnedCopies = useMemo(
    () => Object.values(effectiveCounts).reduce((sum, n) => sum + n, 0),
    [effectiveCounts]
  );

  // Rescue bonus only applies in offline guest mode
  const canClaimBonus = !isSignedIn && effectiveCoins < BOOSTER_PRICE && totalOwnedCopies === 0;

  const handleSignIn = async () => {
    playSoftClick(soundEnabled);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Zalogowano pomyślnie!', 'green');
    } catch {
      showToast('Logowanie zostało anulowane lub nie powiodło się.', 'gold');
    }
  };

  const handleSignOut = async () => {
    playSoftClick(soundEnabled);
    try {
      await signOut(auth);
      showToast('Wylogowano z konta.', 'gold');
    } catch {
      showToast('Nie udało się wylogować.', 'gold');
    }
  };

  const handleClaimDaily = async () => {
    if (!canClaimDaily || claimingDaily) return;
    setClaimingDaily(true);
    try {
      if (isSignedIn && uid) {
        const res = await claimDailyRewardTx(uid);
        if (res.claimed) {
          playDailyRewardChime(soundEnabled);
          showToast(
            `Codzienna nagroda · +${formatCoins(DAILY_REWARD_COINS)} monet i +${formatCoins(DAILY_REWARD_CANDY_CANES)} lasek!`,
            'green'
          );
        } else {
          showToast('Dzisiejsza nagroda została już odebrana.', 'gold');
        }
      } else {
        playDailyRewardChime(soundEnabled);
        setGuestState((prev) => ({
          ...prev,
          coins: prev.coins + DAILY_REWARD_COINS,
          candyCanes: prev.candyCanes + DAILY_REWARD_CANDY_CANES,
          lastDailyClaimDay: todayUtc,
        }));
        showToast(
          `Codzienna nagroda · +${formatCoins(DAILY_REWARD_COINS)} monet i +${formatCoins(DAILY_REWARD_CANDY_CANES)} lasek!`,
          'green'
        );
      }
    } catch {
      showToast('Nie udało się odebrać dziennej nagrody.', 'gold');
    } finally {
      setClaimingDaily(false);
    }
  };

  const handlePurchaseBooster = async (drawnCardIds: string[]): Promise<boolean> => {
    if (drawnCardIds.length === 0 || effectiveCoins < BOOSTER_PRICE) return false;
    if (isSignedIn && uid) {
      const ok = await openBoosterAtomicTx(uid, drawnCardIds);
      if (ok) playCoinChime(soundEnabled);
      return ok;
    }

    playCoinChime(soundEnabled);
    setGuestState((prev) => {
      if (prev.coins < BOOSTER_PRICE) return prev;
      const nextCounts = { ...prev.counts };
      for (const id of drawnCardIds) {
        nextCounts[id] = (nextCounts[id] ?? 0) + 1;
      }
      return {
        ...prev,
        coins: prev.coins - BOOSTER_PRICE,
        counts: nextCounts,
        unlockedIds: syncUnlockedIds(nextCounts),
        packsOpened: prev.packsOpened + 1,
      };
    });
    return true;
  };

  const handlePurchaseChristmasBooster = async (drawnCardIds: string[]): Promise<boolean> => {
    if (drawnCardIds.length === 0 || effectiveCandyCanes < XMAS_BOOSTER_PRICE) return false;
    if (isSignedIn && uid) {
      const ok = await openChristmasBoosterAtomicTx(uid, drawnCardIds);
      if (ok) playCoinChime(soundEnabled);
      return ok;
    }

    playCoinChime(soundEnabled);
    setGuestState((prev) => {
      if (prev.candyCanes < XMAS_BOOSTER_PRICE) return prev;
      const nextCounts = { ...prev.counts };
      for (const id of drawnCardIds) {
        nextCounts[id] = (nextCounts[id] ?? 0) + 1;
      }
      return {
        ...prev,
        candyCanes: prev.candyCanes - XMAS_BOOSTER_PRICE,
        counts: nextCounts,
        unlockedIds: syncUnlockedIds(nextCounts),
        packsOpened: prev.packsOpened + 1,
      };
    });
    return true;
  };

  const handleClaimCandyGameReward = async (
    rawReward: number
  ): Promise<{ granted: boolean; reward: number; cooldownSec?: number }> => {
    const reward = Math.max(0, Math.min(MAX_CANDY_GAME_REWARD, Math.floor(rawReward)));
    if (reward <= 0) return { granted: false, reward: 0 };

    if (isSignedIn && uid) {
      try {
        const res = await grantCandyGameRewardTx(uid, reward);
        if (res.granted) {
          showToast(`Zdobyto +${formatCoins(res.reward)} lasek cukrowych!`, 'green');
        } else if (res.cooldownSec) {
          showToast(`Odczekaj jeszcze ${res.cooldownSec} s przed kolejnym odbiorem.`, 'gold');
        }
        return res;
      } catch {
        showToast('Nie udało się zapisać nagrody lasek cukrowych.', 'gold');
        return { granted: false, reward: 0 };
      }
    }

    const now = Date.now();
    if (now < guestCandyCooldownUntil) {
      const cooldownSec = Math.ceil((guestCandyCooldownUntil - now) / 1000);
      showToast(`Odczekaj jeszcze ${cooldownSec} s przed kolejnym odbiorem.`, 'gold');
      return { granted: false, reward: 0, cooldownSec };
    }

    setGuestState((prev) => ({
      ...prev,
      candyCanes: prev.candyCanes + reward,
    }));
    setGuestCandyCooldownUntil(now + CANDY_GAME_COOLDOWN_SEC * 1000);
    showToast(`Zdobyto +${formatCoins(reward)} lasek cukrowych!`, 'green');
    return { granted: true, reward };
  };

  const handleExchangeCoinsForCandy = async (): Promise<boolean> => {
    if (effectiveCoins < CANDY_EXCHANGE_COIN_COST) return false;
    if (isSignedIn && uid) {
      try {
        const ok = await exchangeCoinsForCandyCanesTx(uid);
        if (ok) {
          playCoinChime(soundEnabled);
          showToast(
            `Wymieniono ${formatCoins(CANDY_EXCHANGE_COIN_COST)} monet na +${formatCoins(CANDY_EXCHANGE_REWARD)} lasek!`,
            'green'
          );
        }
        return ok;
      } catch {
        showToast('Nie udało się wymienić monet na laski cukrowe.', 'gold');
        return false;
      }
    }

    playCoinChime(soundEnabled);
    setGuestState((prev) => {
      if (prev.coins < CANDY_EXCHANGE_COIN_COST) return prev;
      return {
        ...prev,
        coins: prev.coins - CANDY_EXCHANGE_COIN_COST,
        candyCanes: prev.candyCanes + CANDY_EXCHANGE_REWARD,
      };
    });
    showToast(
      `Wymieniono ${formatCoins(CANDY_EXCHANGE_COIN_COST)} monet na +${formatCoins(CANDY_EXCHANGE_REWARD)} lasek!`,
      'green'
    );
    return true;
  };

  const handleCardPulled = (cardId: string) => {
    setSelectedCardId(cardId);
  };

  const handleBuyCard = async (card: TradingCard, price: number) => {
    if (effectiveCoins < price) return;
    if (isSignedIn && uid) {
      const ok = await shopBuyCardTx(uid, card.id, price);
      if (ok) {
        playCoinChime(soundEnabled);
        showToast(`Kupiono ${card.name} za ${formatCoins(price)} monet`, 'gold');
      }
      return;
    }

    playCoinChime(soundEnabled);
    setGuestState((prev) => {
      if (prev.coins < price) return prev;
      const nextCounts = {
        ...prev.counts,
        [card.id]: (prev.counts[card.id] ?? 0) + 1,
      };
      return {
        ...prev,
        coins: prev.coins - price,
        counts: nextCounts,
        unlockedIds: syncUnlockedIds(nextCounts),
      };
    });
    showToast(`Kupiono ${card.name} za ${formatCoins(price)} monet`, 'gold');
  };

  const handleSellCard = async (card: TradingCard, price: number) => {
    if (card.nonSellable || card.id.startsWith('xmas-')) {
      showToast('Kart z boostera świątecznego nie można sprzedawać.', 'gold');
      return;
    }
    if ((effectiveCounts[card.id] ?? 0) <= 0) return;
    if (isSignedIn && uid) {
      const ok = await shopSellCardTx(uid, card.id, price);
      if (ok) {
        playCoinChime(soundEnabled);
        showToast(`Sprzedano ${card.name} · +${formatCoins(price)} monet`, 'green');
      }
      return;
    }

    playCoinChime(soundEnabled);
    setGuestState((prev) => {
      const current = prev.counts[card.id] ?? 0;
      if (current <= 0) return prev;
      const nextCounts = { ...prev.counts };
      if (current === 1) {
        delete nextCounts[card.id];
      } else {
        nextCounts[card.id] = current - 1;
      }
      return {
        ...prev,
        coins: prev.coins + price,
        counts: nextCounts,
        unlockedIds: syncUnlockedIds(nextCounts),
      };
    });
    showToast(`Sprzedano ${card.name} · +${formatCoins(price)} monet`, 'green');
  };

  const handleSellDuplicates = async () => {
    if (isSignedIn && uid) {
      const res = await shopSellDuplicatesTx(uid, ALL_CARDS);
      if (res.soldCount > 0) {
        playCoinChime(soundEnabled);
        showToast(
          `Sprzedano duplikaty (${res.soldCount} szt.) · +${formatCoins(res.earned)} monet`,
          'green'
        );
      }
      return;
    }

    let soldCount = 0;
    let earned = 0;
    const nextCounts: Record<string, number> = { ...guestState.counts };
    for (const card of ALL_CARDS) {
      if (card.nonSellable || card.id.startsWith('xmas-')) continue;
      const owned = nextCounts[card.id] ?? 0;
      if (owned > 1) {
        const extra = owned - 1;
        soldCount += extra;
        earned += extra * getCardMarketPrice(card).sell;
        nextCounts[card.id] = 1;
      }
    }
    if (soldCount === 0) return;
    playCoinChime(soundEnabled);
    setGuestState((prev) => ({
      ...prev,
      coins: prev.coins + earned,
      counts: nextCounts,
      unlockedIds: syncUnlockedIds(nextCounts),
    }));
    showToast(`Sprzedano duplikaty (${soldCount} szt.) · +${formatCoins(earned)} monet`, 'green');
  };

  const handleClaimBonus = () => {
    if (!canClaimBonus) return;
    playCoinChime(soundEnabled);
    setGuestState((prev) => ({
      ...prev,
      coins: prev.coins + RESCUE_COINS,
    }));
    showToast(`Otrzymano premię · +${formatCoins(RESCUE_COINS)} monet`, 'green');
  };

  const handleCreateListing = async (cardId: string, price: number) => {
    if (cardId.startsWith('xmas-')) {
      showToast('Kart z boostera świątecznego nie można wystawiać na rynek.', 'gold');
      return;
    }
    if (!uid || !authUser) return;
    await createPlayerListingTx(
      uid,
      sanitizeDisplayName(cloudProfile?.displayName ?? authUser.displayName),
      cardId,
      price
    );
    playCoinChime(soundEnabled);
    const card = ALL_CARDS.find((c) => c.id === cardId);
    showToast(`Wystawiono ${card?.name ?? 'kartę'} za ${formatCoins(price)} monet`, 'gold');
  };

  const handleBuyListing = async (listing: MarketListingDoc) => {
    if (!uid || !authUser) return;
    const res = await buyPlayerListingTx(
      uid,
      sanitizeDisplayName(cloudProfile?.displayName ?? authUser.displayName),
      listing.id
    );
    playCoinChime(soundEnabled);
    const card = ALL_CARDS.find((c) => c.id === res.cardId);
    showToast(`Kupiono ${card?.name ?? 'kartę'} od gracza za ${formatCoins(res.price)} monet`, 'green');
  };

  const handleCancelListing = async (listing: MarketListingDoc) => {
    if (!uid) return;
    await cancelPlayerListingTx(uid, listing.id);
    playSoftClick(soundEnabled);
    showToast('Oferta wycofana — karta wróciła do kolekcji.', 'gold');
  };

  const handleClaimPayout = async (listing: MarketListingDoc) => {
    if (!uid) return;
    const amount = await claimListingPayoutTx(uid, listing.id);
    playCoinChime(soundEnabled);
    showToast(`Odebrano wypłatę · +${formatCoins(amount)} monet`, 'green');
  };

  const toggleSound = () => {
    setGuestState((prev) => {
      const next = !prev.soundEnabled;
      if (next) playSoftClick(true);
      return { ...prev, soundEnabled: next };
    });
  };

  const switchView = (nextView: ViewMode) => {
    playSoftClick(soundEnabled);
    if (nextView !== 'booster') {
      setPreferredPack(undefined);
    }
    setView(nextView);
  };

  const openInspectorFor = (cardId: string) => {
    setSelectedCardId(cardId);
    setView('card');
  };

  const userDisplayName = sanitizeDisplayName(cloudProfile?.displayName ?? authUser?.displayName);

  return (
    <div className="table-surface flex min-h-screen flex-col text-[#f4f1ea]">
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#0d0f13]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => switchView('booster')}
            className="font-display text-base sm:text-xl font-bold tracking-tight text-[#f7f2e8] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f3dc8a]"
          >
            Countryballs<span className="hidden sm:inline"> TCG</span>
          </button>

          {/* Zone 2: Primary navigation links */}
          <nav
            className="flex h-full items-center gap-2.5 sm:gap-6 text-xs sm:text-sm font-medium"
            aria-label="Nawigacja główna"
          >
            <button
              type="button"
              onClick={() => switchView('booster')}
              className={`relative flex h-full items-center transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'booster' ? 'text-[#f3dc8a]' : 'text-[#b8b1a6] hover:text-white'
              }`}
            >
              Booster
              {view === 'booster' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#c81e2b]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => switchView('card')}
              className={`relative flex h-full items-center transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'card' ? 'text-[#f3dc8a]' : 'text-[#b8b1a6] hover:text-white'
              }`}
            >
              Karty
              {view === 'card' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#c81e2b]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => switchView('collection')}
              className={`relative flex h-full items-center transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'collection' ? 'text-[#f3dc8a]' : 'text-[#b8b1a6] hover:text-white'
              }`}
            >
              Kolekcja
              {view === 'collection' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#c81e2b]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => switchView('market')}
              className={`relative flex h-full items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'market' ? 'text-[#f3dc8a]' : 'text-[#b8b1a6] hover:text-white'
              }`}
            >
              <span>Rynek</span>
              {unclaimedPayoutCount > 0 && (
                <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[#071810] tabular-nums">
                  {unclaimedPayoutCount}
                </span>
              )}
              {view === 'market' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#c81e2b]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => switchView('candy')}
              className={`relative hidden sm:flex h-full items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'candy' ? 'text-[#f3dc8a]' : 'text-rose-200/85 hover:text-rose-100'
              }`}
            >
              <CandyCane className="h-3.5 w-3.5 text-rose-300" />
              <span>Laski</span>
              {view === 'candy' && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#c81e2b]" />
              )}
            </button>
          </nav>

          {/* Zone 3: Daily reward + Coin balance + Auth + Sound */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canClaimDaily && (
              <button
                type="button"
                disabled={claimingDaily}
                onClick={handleClaimDaily}
                title={`Odbierz codzienną nagrodę: +${DAILY_REWARD_COINS} monet i +${DAILY_REWARD_CANDY_CANES} lasek cukrowych`}
                className="inline-flex h-9 sm:h-10 items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2.5 sm:px-3 text-[11px] sm:text-xs font-mono font-bold text-emerald-200 transition-colors hover:bg-emerald-500/30 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <Gift className="h-3.5 w-3.5" />
                <span>+{DAILY_REWARD_COINS}</span>
                <span className="hidden md:inline text-rose-200">+{DAILY_REWARD_CANDY_CANES}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => switchView('candy')}
              title={`Laski cukrowe: ${formatCoins(effectiveCandyCanes)} — kliknij, aby zdobyć więcej`}
              aria-label={`Saldo lasek cukrowych: ${formatCoins(effectiveCandyCanes)} — zdobądź laski cukrowe`}
              className="inline-flex h-9 sm:h-10 items-center gap-1 rounded-lg border border-rose-400/35 bg-[#241418] px-2 sm:px-2.5 text-xs font-mono font-bold text-rose-200 transition-colors hover:border-rose-300/60 hover:bg-[#31191f] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <CandyCane className="h-3.5 w-3.5 text-rose-300" />
              <span>{formatCoins(effectiveCandyCanes)}</span>
            </button>

            <button
              type="button"
              onClick={() => switchView('market')}
              aria-label={`Saldo: ${formatCoins(effectiveCoins)} monet — przejdź do rynku`}
              className="inline-flex h-9 sm:h-10 items-center gap-1 rounded-lg border border-[#f3dc8a]/30 bg-[#171b24] px-2.5 sm:px-3 text-xs font-mono font-bold text-[#f3dc8a] transition-colors hover:border-[#f3dc8a]/55 hover:bg-[#1e2330] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <Coins className="h-3.5 w-3.5 text-[#f3dc8a]" />
              <span>{formatCoins(effectiveCoins)}</span>
            </button>

            {authUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Zalogowano jako ${userDisplayName} — kliknij, aby wylogować`}
                aria-label={`Wyloguj (${userDisplayName})`}
                className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-lg border border-white/12 bg-[#161a22] px-2.5 text-xs font-medium text-[#e5dfd5] transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="hidden lg:inline max-w-[96px] truncate">{userDisplayName}</span>
                <LogOut className="h-3.5 w-3.5 text-[#b8b1a6]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                aria-label="Zaloguj się przez Google"
                className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-lg bg-[#c81e2b] px-2.5 sm:px-3 text-xs font-semibold text-white transition-colors hover:bg-[#dc2634] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Zaloguj</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Wycisz dźwięki' : 'Włącz dźwięki'}
              aria-pressed={soundEnabled}
              className="inline-flex h-9 sm:h-10 w-9 sm:w-auto items-center justify-center rounded-lg border border-white/12 bg-[#161a22] sm:px-3 text-xs font-medium text-[#e5dfd5] transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[#f3dc8a]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#8c877f]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex flex-1 flex-col">
        {view === 'booster' && (
          <BoosterStage
            allCards={ALL_CARDS}
            ww2Cards={WW2_CARDS}
            ww2CoverCard={POLSKA_CARD}
            modernCards={MODERN_CARDS}
            modernCoverCard={MODERN_USA_CARD}
            xmasCards={XMAS_CARDS}
            xmasCoverCard={XMAS_POLSKA_CARD}
            unlockedIds={effectiveUnlockedIds}
            counts={effectiveCounts}
            coins={effectiveCoins}
            candyCanes={effectiveCandyCanes}
            boosterPrice={BOOSTER_PRICE}
            xmasBoosterPrice={XMAS_BOOSTER_PRICE}
            canClaimBonus={canClaimBonus}
            soundEnabled={soundEnabled}
            packsOpened={effectivePacksOpened}
            onPurchaseBooster={handlePurchaseBooster}
            onPurchaseChristmasBooster={handlePurchaseChristmasBooster}
            onCardPulled={handleCardPulled}
            onSellCard={handleSellCard}
            onClaimBonus={handleClaimBonus}
            onOpenMarket={() => switchView('market')}
            onOpenCandyEarn={() => switchView('candy')}
            onOpenAlbum={() => switchView('collection')}
            onOpenInspector={openInspectorFor}
            initialPack={preferredPack}
          />
        )}

        {view === 'card' && (
          <CardInspector
            cards={ALL_CARDS}
            selectedCardId={selectedCardId}
            unlockedIds={effectiveUnlockedIds}
            counts={effectiveCounts}
            soundEnabled={soundEnabled}
            onSelectCard={setSelectedCardId}
            onSellCard={handleSellCard}
            onGoToBooster={() => switchView('booster')}
            onGoToMarket={() => switchView('market')}
            onGoToCollection={() => switchView('collection')}
          />
        )}

        {view === 'collection' && (
          <CollectionAlbum
            cards={ALL_CARDS}
            unlockedIds={effectiveUnlockedIds}
            counts={effectiveCounts}
            packsOpened={effectivePacksOpened}
            soundEnabled={soundEnabled}
            onInspectCard={openInspectorFor}
            onGoToBooster={() => switchView('booster')}
            onGoToMarket={() => switchView('market')}
          />
        )}

        {view === 'market' && (
          <MarketView
            cards={ALL_CARDS}
            coins={effectiveCoins}
            counts={effectiveCounts}
            soundEnabled={soundEnabled}
            isSignedIn={isSignedIn}
            currentUserId={uid}
            activeListings={activeListings}
            myListings={myListings}
            onSignIn={handleSignIn}
            onBuyCard={handleBuyCard}
            onSellCard={handleSellCard}
            onSellDuplicates={handleSellDuplicates}
            onCreateListing={handleCreateListing}
            onBuyListing={handleBuyListing}
            onCancelListing={handleCancelListing}
            onClaimPayout={handleClaimPayout}
            onInspectCard={openInspectorFor}
            onGoToBooster={() => switchView('booster')}
          />
        )}

        {view === 'candy' && (
          <CandyEarnView
            cards={ALL_CARDS}
            coins={effectiveCoins}
            candyCanes={effectiveCandyCanes}
            soundEnabled={soundEnabled}
            canClaimDaily={canClaimDaily}
            claimingDaily={claimingDaily}
            cooldownUntilMs={
              isSignedIn
                ? (cloudProfile?.lastCandyGameAt
                    ? cloudProfile.lastCandyGameAt.toMillis() + CANDY_GAME_COOLDOWN_SEC * 1000
                    : 0)
                : guestCandyCooldownUntil
            }
            onClaimGameReward={handleClaimCandyGameReward}
            onExchangeCoins={handleExchangeCoinsForCandy}
            onClaimDaily={handleClaimDaily}
            onGoToChristmasBooster={() => {
              setPreferredPack('christmas');
              setView('booster');
            }}
          />
        )}
      </main>

      {/* Floating transaction feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`animate-toast-enter fixed bottom-6 left-1/2 z-50 inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold shadow-[0_14px_34px_-10px_rgba(0,0,0,0.85)] backdrop-blur-md whitespace-nowrap tabular-nums ${
            toast.tone === 'green'
              ? 'border-emerald-400/40 bg-[#10241b]/95 text-emerald-200'
              : 'border-[#f3dc8a]/40 bg-[#1c1a14]/95 text-[#f3dc8a]'
          }`}
        >
          {toast.tone === 'green' ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Coins className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Quiet Footer */}
      <footer className="border-t border-white/6 py-5 text-center text-xs text-[#7e786f]">
        Countryballs TCG · II Wojna Światowa, Czasy Teraźniejsze &amp; Świąteczny — {ALL_CARDS.length} kart kolekcjonerskich
      </footer>
    </div>
  );
}
