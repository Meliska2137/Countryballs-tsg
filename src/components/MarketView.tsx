import { useMemo, useState, useEffect } from 'react';
import {
  Coins,
  ShoppingBag,
  Tag,
  Sparkles,
  PackageOpen,
  Users,
  Plus,
  X,
  LogIn,
  CheckCircle2,
  Search,
  Lock,
} from 'lucide-react';
import type { TradingCard } from '../data/cards';
import type { MarketListingDoc } from '../services/gameService';
import {
  getCardMarketPrice,
  formatCoins,
  BOOSTER_PRICE,
  DAILY_REWARD_COINS,
  MIN_LISTING_PRICE,
  MAX_LISTING_PRICE,
} from '../data/economy';
import { PolandCard } from './PolandCard';
import { playSoftClick } from '../utils/sound';

type MarketSection = 'players' | 'catalog';
type CatalogFilter = 'all' | 'missing' | 'owned' | 'duplicates' | 'fullart' | 'mythic' | 'christmas';
type MarketSort = 'number' | 'price_asc' | 'price_desc' | 'hp_desc';

interface MarketViewProps {
  cards: TradingCard[];
  coins: number;
  counts: Record<string, number>;
  soundEnabled: boolean;
  isSignedIn: boolean;
  currentUserId: string | null;
  activeListings: MarketListingDoc[];
  myListings: MarketListingDoc[];
  onSignIn: () => void;
  onBuyCard: (card: TradingCard, price: number) => void;
  onSellCard: (card: TradingCard, price: number) => void;
  onSellDuplicates: () => void;
  onCreateListing: (cardId: string, price: number) => Promise<void>;
  onBuyListing: (listing: MarketListingDoc) => Promise<void>;
  onCancelListing: (listing: MarketListingDoc) => Promise<void>;
  onClaimPayout: (listing: MarketListingDoc) => Promise<void>;
  onInspectCard: (cardId: string) => void;
  onGoToBooster: () => void;
}

const FILTER_OPTIONS: { id: CatalogFilter; label: string }[] = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'missing', label: 'Do kupienia' },
  { id: 'owned', label: 'W kolekcji' },
  { id: 'duplicates', label: 'Duplikaty' },
  { id: 'fullart', label: 'Full Art ★' },
  { id: 'mythic', label: 'Mityczne ✦' },
  { id: 'christmas', label: 'Świąteczne' },
];

export function MarketView({
  cards,
  coins,
  counts,
  soundEnabled,
  isSignedIn,
  currentUserId,
  activeListings,
  myListings,
  onSignIn,
  onBuyCard,
  onSellCard,
  onSellDuplicates,
  onCreateListing,
  onBuyListing,
  onCancelListing,
  onClaimPayout,
  onInspectCard,
  onGoToBooster,
}: MarketViewProps) {
  const [section, setSection] = useState<MarketSection>('players');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<MarketSort>('number');

  const ownedCards = useMemo(
    () => cards.filter((c) => !c.nonSellable && (counts[c.id] ?? 0) > 0),
    [cards, counts]
  );

  const ownedUniqueTotal = useMemo(
    () => cards.filter((c) => (counts[c.id] ?? 0) > 0).length,
    [cards, counts]
  );

  const [listCardId, setListCardId] = useState<string>('');
  const [listPrice, setListPrice] = useState<string>('120');
  const [listError, setListError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (ownedCards.length === 0) {
      setListCardId('');
      return;
    }
    if (!ownedCards.some((c) => c.id === listCardId)) {
      const first = ownedCards[0];
      setListCardId(first.id);
      const suggested = Math.round(getCardMarketPrice(first).sell * 1.4);
      setListPrice(String(Math.min(MAX_LISTING_PRICE, Math.max(MIN_LISTING_PRICE, suggested))));
    }
  }, [ownedCards, listCardId]);

  const cardMap = useMemo(() => {
    const map = new Map<string, TradingCard>();
    for (const c of cards) map.set(c.id, c);
    return map;
  }, [cards]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const otherPlayerListings = useMemo(() => {
    const base = activeListings.filter((l) => {
      if (l.sellerId === currentUserId) return false;
      if (!normalizedSearch) return true;
      const card = cardMap.get(l.cardId);
      const text = `${card?.name ?? l.cardId} ${card?.number ?? ''} ${card?.setName ?? ''} ${l.sellerName}`.toLowerCase();
      return text.includes(normalizedSearch);
    });
    if (sortBy === 'price_asc') return [...base].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') return [...base].sort((a, b) => b.price - a.price);
    if (sortBy === 'hp_desc') {
      return [...base].sort((a, b) => (cardMap.get(b.cardId)?.hp ?? 0) - (cardMap.get(a.cardId)?.hp ?? 0));
    }
    return base;
  }, [activeListings, currentUserId, normalizedSearch, cardMap, sortBy]);

  const unclaimedSales = useMemo(
    () => myListings.filter((l) => l.status === 'sold' && !l.payoutClaimed),
    [myListings]
  );

  const myActiveAndRecent = useMemo(
    () => myListings.slice(0, 12),
    [myListings]
  );

  const duplicateSummary = useMemo(() => {
    let extraCount = 0;
    let totalValue = 0;
    for (const card of cards) {
      if (card.nonSellable) continue;
      const owned = counts[card.id] ?? 0;
      if (owned > 1) {
        const extra = owned - 1;
        extraCount += extra;
        totalValue += extra * getCardMarketPrice(card).sell;
      }
    }
    return { extraCount, totalValue };
  }, [cards, counts]);

  const filteredCatalog = useMemo(() => {
    const base = cards.filter((card) => {
      const owned = counts[card.id] ?? 0;
      if (filter === 'missing' && (owned !== 0 || card.nonSellable)) return false;
      if (filter === 'owned' && owned <= 0) return false;
      if (filter === 'duplicates' && (owned <= 1 || card.nonSellable)) return false;
      if (filter === 'fullart' && (!card.isFullArt || card.isMythic)) return false;
      if (filter === 'mythic' && !card.isMythic) return false;
      if (filter === 'christmas' && !card.nonSellable) return false;
      if (normalizedSearch) {
        const text = `${card.name} ${card.number} ${card.setName} ${card.rarity}`.toLowerCase();
        if (!text.includes(normalizedSearch)) return false;
      }
      return true;
    });
    if (sortBy === 'price_asc') {
      return [...base].sort((a, b) => getCardMarketPrice(a).buy - getCardMarketPrice(b).buy);
    }
    if (sortBy === 'price_desc') {
      return [...base].sort((a, b) => getCardMarketPrice(b).buy - getCardMarketPrice(a).buy);
    }
    if (sortBy === 'hp_desc') {
      return [...base].sort((a, b) => b.hp - a.hp);
    }
    return base;
  }, [cards, counts, filter, normalizedSearch, sortBy]);

  const selectedListCard = cardMap.get(listCardId);
  const ownedUniqueCount = ownedUniqueTotal;

  const handleSubmitListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setListError(null);
    if (!listCardId) {
      setListError('Wybierz kartę do wystawienia.');
      return;
    }
    const parsedPrice = Math.floor(Number(listPrice));
    if (
      !Number.isFinite(parsedPrice) ||
      parsedPrice < MIN_LISTING_PRICE ||
      parsedPrice > MAX_LISTING_PRICE
    ) {
      setListError(`Podaj cenę od ${MIN_LISTING_PRICE} do ${formatCoins(MAX_LISTING_PRICE)} monet.`);
      return;
    }
    setBusyId('create');
    try {
      await onCreateListing(listCardId, parsedPrice);
      setListError(null);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Nie udało się wystawić oferty.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="animate-view-enter mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-5 py-10 sm:py-14">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#f3dc8a]/90">
            Countryballs TCG · II Wojna Światowa, Czasy Teraźniejsze &amp; Świąteczny
          </p>
          <h1 className="font-display mt-1 text-[clamp(2rem,3.5vw,2.8rem)] font-bold tracking-tight text-[#f7f2e8] leading-tight">
            Rynek kart
          </h1>
          <p className="mt-1.5 text-sm text-[#b8b1a6]">
            Handluj kartami z innymi graczami lub kupuj i sprzedawaj bezpośrednio w sklepie katalogowym (booster kosztuje {formatCoins(BOOSTER_PRICE)} monet).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-lg border border-[#f3dc8a]/30 bg-[#171b24] px-4 py-2 text-sm tabular-nums">
            <Coins className="h-4 w-4 text-[#f3dc8a]" />
            <span className="font-mono font-bold text-[#f7f2e8]">{formatCoins(coins)}</span>
            <span className="text-xs text-[#9c968d]">monet</span>
          </div>

          {section === 'catalog' && duplicateSummary.extraCount > 0 && (
            <button
              type="button"
              onClick={onSellDuplicates}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <Tag className="h-3.5 w-3.5" />
              Sprzedaj duplikaty ({duplicateSummary.extraCount}) · +{formatCoins(duplicateSummary.totalValue)}
            </button>
          )}
        </div>
      </div>

      {/* Primary Section Switcher: Rynek graczy vs Sklep katalogowy */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#151820] p-1"
          role="tablist"
          aria-label="Tryb rynku"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'players'}
            onClick={() => {
              playSoftClick(soundEnabled);
              setSection('players');
            }}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] ${
              section === 'players'
                ? 'bg-[#c81e2b] text-white shadow-sm'
                : 'text-[#b8b1a6] hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" />
            Rynek graczy
            {isSignedIn && otherPlayerListings.length > 0 && (
              <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                {otherPlayerListings.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === 'catalog'}
            onClick={() => {
              playSoftClick(soundEnabled);
              setSection('catalog');
            }}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] ${
              section === 'catalog'
                ? 'bg-[#262b38] text-[#f3dc8a] shadow-sm'
                : 'text-[#b8b1a6] hover:text-white'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            Sklep katalogowy
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <label className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a847b]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Szukaj karty lub gracza..."
              className="h-9 w-full rounded-lg border border-white/12 bg-[#151820] pl-9 pr-3 text-xs text-[#f7f2e8] placeholder:text-[#7c766d] focus:border-[#f3dc8a]/50 focus:outline-none"
            />
          </label>
          <select
            aria-label="Sortuj oferty"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as MarketSort)}
            className="h-9 rounded-lg border border-white/12 bg-[#151820] px-2.5 text-xs font-medium text-[#e5dfd5] focus:border-[#f3dc8a]/50 focus:outline-none cursor-pointer"
          >
            <option value="number">Domyślnie</option>
            <option value="price_asc">Cena rosnąco</option>
            <option value="price_desc">Cena malejąco</option>
            <option value="hp_desc">HP malejąco</option>
          </select>
          <span className="hidden lg:inline text-xs text-[#9c968d] tabular-nums">
            Unikalne: {ownedUniqueCount}/{cards.length}
          </span>
        </div>
      </div>

      {/* ============ PLAYER-TO-PLAYER MARKET ============ */}
      {section === 'players' && (
        <div className="mt-8 space-y-10">
          {!isSignedIn ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#f3dc8a]/25 bg-[#14171f]/85 px-6 py-14 text-center">
              <Users className="h-9 w-9 text-[#f3dc8a]" />
              <h2 className="font-display mt-3 text-2xl font-bold text-[#f7f2e8]">
                Zaloguj się, aby handlować z graczami
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#b8b1a6]">
                Po zalogowaniu przez Google zyskujesz zapis kolekcji w chmurze, codzienną nagrodę{' '}
                <span className="font-semibold text-[#f3dc8a]">+{formatCoins(DAILY_REWARD_COINS)} monet</span>{' '}
                oraz dostęp do żywego rynku ofert innych graczy.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#c81e2b] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(200,30,43,0.6)] transition-all hover:bg-[#dc2634] active:scale-[0.98] cursor-pointer whitespace-nowrap"
              >
                <LogIn className="h-4 w-4" />
                Zaloguj się przez Google
              </button>
            </div>
          ) : (
            <>
              {/* Pending Payouts Banner */}
              {unclaimedSales.length > 0 && (
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-emerald-200">
                      Sprzedane karty — odbierz monety!
                    </h2>
                    <span className="text-xs text-emerald-300/90 tabular-nums">
                      Oczekujące wypłaty: {unclaimedSales.length}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {unclaimedSales.map((sale) => {
                      const card = cardMap.get(sale.cardId);
                      return (
                        <div
                          key={sale.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-[#101e18]/90 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="font-display truncate text-sm font-bold text-white">
                              {card?.name ?? sale.cardId}
                            </div>
                            <div className="truncate text-xs text-emerald-200/80">
                              Kupujący: {sale.buyerName || 'Gracz'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === sale.id}
                            onClick={async () => {
                              setBusyId(sale.id);
                              try {
                                await onClaimPayout(sale);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-[#0b1912] transition-colors hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                          >
                            <Coins className="h-3.5 w-3.5" />
                            Odbierz +{formatCoins(sale.price)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Create Listing Form */}
              <form
                onSubmit={handleSubmitListing}
                className="rounded-2xl border border-white/10 bg-[#14171f]/85 p-5 sm:p-6"
              >
                <h2 className="font-display text-lg font-semibold text-[#f3dc8a]">
                  Wystaw kartę na rynek graczy
                </h2>
                {ownedCards.length === 0 ? (
                  <p className="mt-2 text-sm text-[#a8a196]">
                    Nie masz jeszcze żadnych kart do wystawienia. Otwórz booster albo kup kartę w sklepie katalogowym.
                  </p>
                ) : (
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <label className="flex flex-1 flex-col gap-1.5 text-xs text-[#b8b1a6]">
                      <span>Wybierz kartę z kolekcji</span>
                      <select
                        value={listCardId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setListCardId(id);
                          const chosen = cardMap.get(id);
                          if (chosen) {
                            const suggested = Math.round(getCardMarketPrice(chosen).sell * 1.4);
                            setListPrice(
                              String(Math.min(MAX_LISTING_PRICE, Math.max(MIN_LISTING_PRICE, suggested)))
                            );
                          }
                        }}
                        className="h-11 rounded-lg border border-white/14 bg-[#0e1117] px-3 text-sm text-[#f7f2e8] focus:border-[#f3dc8a]/60 focus:outline-none"
                      >
                        {ownedCards.map((card) => (
                          <option key={card.id} value={card.id}>
                            {card.number} · {card.name} ({card.rarity}) — {counts[card.id] ?? 0} szt.
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex w-full flex-col gap-1.5 text-xs text-[#b8b1a6] sm:w-44">
                      <span>Cena ({MIN_LISTING_PRICE}–{formatCoins(MAX_LISTING_PRICE)})</span>
                      <input
                        type="number"
                        min={MIN_LISTING_PRICE}
                        max={MAX_LISTING_PRICE}
                        step={1}
                        value={listPrice}
                        onChange={(e) => setListPrice(e.target.value)}
                        className="h-11 rounded-lg border border-white/14 bg-[#0e1117] px-3 font-mono text-sm text-[#f7f2e8] tabular-nums focus:border-[#f3dc8a]/60 focus:outline-none"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={busyId === 'create'}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#c81e2b] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#dc2634] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      {busyId === 'create' ? 'Wystawianie...' : 'Wystaw ofertę'}
                    </button>
                  </div>
                )}
                {selectedListCard && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#9c968d] tabular-nums">
                    <span>Sugerowana cena:</span>
                    {[
                      { label: 'Skup', val: getCardMarketPrice(selectedListCard).sell },
                      { label: 'Uczciwa', val: Math.round(getCardMarketPrice(selectedListCard).sell * 1.4) },
                      { label: 'Sklep -10%', val: Math.round(getCardMarketPrice(selectedListCard).buy * 0.9) },
                    ].map((preset) => {
                      const clamped = Math.min(MAX_LISTING_PRICE, Math.max(MIN_LISTING_PRICE, preset.val));
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setListPrice(String(clamped))}
                          className="rounded-md border border-white/12 bg-[#1a1f29] px-2.5 py-1 text-[11px] font-medium text-[#e5dfd5] transition-colors hover:border-[#f3dc8a]/40 hover:text-[#f3dc8a] cursor-pointer"
                        >
                          {preset.label}: {formatCoins(clamped)}
                        </button>
                      );
                    })}
                  </div>
                )}
                {listError && <p className="mt-2.5 text-xs text-[#ff9b9b]">{listError}</p>}
              </form>

              {/* Other Players' Active Listings */}
              <div>
                <h2 className="font-display text-lg font-semibold tracking-wide text-[#f7f2e8]">
                  Oferty innych graczy ({otherPlayerListings.length})
                </h2>
                {otherPlayerListings.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#14171f]/60 px-6 py-12 text-center">
                    <Sparkles className="h-7 w-7 text-[#f3dc8a]/60" />
                    <p className="mt-2 text-sm text-[#b8b1a6]">
                      Aktualnie nie ma aktywnych ofert od innych graczy. Wystaw swoją kartę powyżej lub zajrzyj później!
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {otherPlayerListings.map((listing) => {
                      const card = cardMap.get(listing.cardId);
                      if (!card) return null;
                      const canAfford = coins >= listing.price;
                      return (
                        <article
                          key={listing.id}
                          className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#14171f]/80 p-5 transition-colors hover:border-[#f3dc8a]/35"
                        >
                          <PolandCard
                            card={card}
                            size="sm"
                            onClick={() => {
                              playSoftClick(soundEnabled);
                              onInspectCard(card.id);
                            }}
                          />
                          <div className="mt-4 w-full text-center">
                            <h3 className="font-display truncate text-lg font-bold text-[#f7f2e8]">
                              {card.name}
                            </h3>
                            <div className="mt-0.5 text-xs text-[#9c968d] tabular-nums">
                              {card.number}/{card.setTotal} · {card.rarity}
                            </div>
                            <div className="mt-1.5 text-xs text-[#f3dc8a]/90 truncate">
                              Sprzedawca: {listing.sellerName}
                            </div>
                            {(() => {
                              const shopBuy = getCardMarketPrice(card).buy;
                              const diff = shopBuy - listing.price;
                              return diff > 0 ? (
                                <div className="mt-1 text-[11px] font-semibold text-emerald-300 tabular-nums">
                                  Taniej niż w sklepie o {formatCoins(diff)} monet!
                                </div>
                              ) : (
                                <div className="mt-1 text-[11px] text-[#8d877e] tabular-nums">
                                  Cena katalogowa: {formatCoins(shopBuy)} monet
                                </div>
                              );
                            })()}
                          </div>
                          <button
                            type="button"
                            disabled={!canAfford || busyId === listing.id}
                            onClick={async () => {
                              setBusyId(listing.id);
                              try {
                                await onBuyListing(listing);
                              } finally {
                                setBusyId(null);
                              }
                            }}
                            className={`mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all tabular-nums whitespace-nowrap ${
                              canAfford
                                ? 'bg-[#c81e2b] text-white shadow-[0_8px_20px_-8px_rgba(200,30,43,0.6)] hover:bg-[#dc2634] active:scale-[0.98] cursor-pointer'
                                : 'border border-white/10 bg-[#1c202a] text-[#7c766d] cursor-not-allowed'
                            }`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            {busyId === listing.id
                              ? 'Kupowanie...'
                              : `Kup · ${formatCoins(listing.price)}`}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* My Listings */}
              {myActiveAndRecent.length > 0 && (
                <div className="border-t border-white/10 pt-8">
                  <h2 className="font-display text-lg font-semibold tracking-wide text-[#e8e1d5]">
                    Moje oferty ({myActiveAndRecent.length})
                  </h2>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {myActiveAndRecent.map((listing) => {
                      const card = cardMap.get(listing.cardId);
                      return (
                        <div
                          key={listing.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#14171f]/80 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="font-display truncate text-sm font-bold text-[#f7f2e8]">
                              {card?.name ?? listing.cardId}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-[#9c968d] tabular-nums">
                              <span className="font-mono text-[#f3dc8a]">
                                {formatCoins(listing.price)} monet
                              </span>
                              <span>·</span>
                              <span>
                                {listing.status === 'active'
                                  ? 'Aktywna'
                                  : listing.status === 'sold'
                                    ? listing.payoutClaimed
                                      ? 'Sprzedana'
                                      : 'Do odbioru'
                                    : 'Anulowana'}
                              </span>
                            </div>
                          </div>

                          {listing.status === 'active' && (
                            <button
                              type="button"
                              disabled={busyId === listing.id}
                              onClick={async () => {
                                setBusyId(listing.id);
                                try {
                                  await onCancelListing(listing);
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/14 bg-[#1c202a] px-3 py-1 text-xs font-semibold text-[#d9d2c7] hover:border-white/30 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              Anuluj
                            </button>
                          )}

                          {listing.status === 'sold' && !listing.payoutClaimed && (
                            <button
                              type="button"
                              disabled={busyId === listing.id}
                              onClick={async () => {
                                setBusyId(listing.id);
                                try {
                                  await onClaimPayout(listing);
                                } finally {
                                  setBusyId(null);
                                }
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-xs font-bold text-[#0b1912] hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                            >
                              <Coins className="h-3.5 w-3.5" />
                              +{formatCoins(listing.price)}
                            </button>
                          )}

                          {listing.status === 'sold' && listing.payoutClaimed && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300/80 whitespace-nowrap shrink-0">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Odebrano
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ============ NPC CATALOG MARKET ============ */}
      {section === 'catalog' && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#151820] p-1 self-start">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    playSoftClick(soundEnabled);
                    setFilter(opt.id);
                  }}
                  className={`inline-flex items-center rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] ${
                    active
                      ? 'bg-[#262b38] text-[#f3dc8a] shadow-sm'
                      : 'text-[#a8a196] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {filteredCatalog.length === 0 ? (
            <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#14171f]/80 px-6 py-16 text-center">
              <Sparkles className="h-8 w-8 text-[#f3dc8a]/70" />
              <p className="font-display mt-3 text-xl font-semibold text-[#f7f2e8]">
                Brak kart w tej zakładce
              </p>
              <button
                type="button"
                onClick={() => {
                  playSoftClick(soundEnabled);
                  if (filter === 'duplicates' || filter === 'owned') {
                    onGoToBooster();
                  } else {
                    setFilter('all');
                  }
                }}
                className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#c81e2b] px-5 py-2 text-sm font-semibold text-[#fffaf5] hover:bg-[#dc2634] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PackageOpen className="h-4 w-4" />
                {filter === 'duplicates' || filter === 'owned' ? 'Idź do boostera' : 'Pokaż wszystkie'}
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredCatalog.map((card) => {
                const owned = counts[card.id] ?? 0;
                const { buy, sell } = getCardMarketPrice(card);
                const canAfford = coins >= buy;

                return (
                  <article
                    key={card.id}
                    className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#14171f]/80 p-5 transition-colors hover:border-[#f3dc8a]/30"
                  >
                    <PolandCard
                      card={card}
                      size="sm"
                      onClick={() => {
                        playSoftClick(soundEnabled);
                        onInspectCard(card.id);
                      }}
                    />

                    <div className="mt-4 w-full text-center">
                      <h2 className="font-display truncate text-lg font-bold text-[#f7f2e8]">
                        {card.name}
                      </h2>
                      <div className="mt-0.5 text-xs text-[#9c968d] tabular-nums">
                        {card.number}/{card.setTotal} · {card.rarity}
                      </div>
                      <div
                        className={`mt-2 inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${
                          owned > 0 ? 'text-emerald-300' : 'text-[#9c968d]'
                        }`}
                      >
                        {owned > 0 ? `W kolekcji: ${owned} szt.` : 'Brak w kolekcji'}
                      </div>
                    </div>

                    <div className="mt-4 flex w-full flex-col gap-2">
                      {card.nonSellable ? (
                        <>
                          <div className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300/25 bg-[#1b1a16]/90 px-3 py-2 text-xs font-semibold text-[#f3dc8a]/90 text-center">
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span>Tylko w boosterze · Niesprzedawalna</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              playSoftClick(soundEnabled);
                              onGoToBooster();
                            }}
                            className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#166534] to-[#991b1b] px-4 py-1.5 text-xs font-semibold text-[#fffaf0] ring-1 ring-[#f3dc8a]/25 transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer whitespace-nowrap"
                          >
                            <PackageOpen className="h-3.5 w-3.5" />
                            Otwórz booster świąteczny
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onBuyCard(card, buy)}
                            className={`inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all tabular-nums whitespace-nowrap ${
                              canAfford
                                ? 'bg-[#c81e2b] text-[#fffaf5] shadow-[0_8px_20px_-8px_rgba(200,30,43,0.6)] hover:bg-[#dc2634] active:scale-[0.98] cursor-pointer'
                                : 'border border-white/10 bg-[#1c202a] text-[#7c766d] cursor-not-allowed'
                            }`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            Kup · {formatCoins(buy)}
                          </button>

                          {owned > 0 ? (
                            <button
                              type="button"
                              onClick={() => onSellCard(card, sell)}
                              className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-[#f3dc8a]/30 bg-[#1a1f29] px-4 py-1.5 text-xs font-semibold text-[#f3dc8a] transition-colors hover:bg-[#f3dc8a]/12 active:scale-[0.98] cursor-pointer tabular-nums whitespace-nowrap"
                            >
                              <Tag className="h-3.5 w-3.5" />
                              Sprzedaj · +{formatCoins(sell)}
                            </button>
                          ) : (
                            <div className="flex min-h-[38px] w-full items-center justify-center text-[11px] text-[#767067] tabular-nums">
                              Skup po zakupie: +{formatCoins(sell)} monet
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
