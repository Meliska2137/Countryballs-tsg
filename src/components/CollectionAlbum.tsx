import { useMemo, useState } from 'react';
import { PackageOpen, Store, Search, Lock } from 'lucide-react';
import type { TradingCard } from '../data/cards';
import { CARDS_PER_BOOSTER, getCardMarketPrice, formatCoins } from '../data/economy';
import { PolandCard } from './PolandCard';
import { playSoftClick } from '../utils/sound';

type AlbumFilter = 'all' | 'owned' | 'missing' | 'duplicates' | 'fullart' | 'mythic' | 'christmas';
type SeriesFilter = 'all' | string;

interface CollectionAlbumProps {
  cards: TradingCard[];
  unlockedIds: string[];
  counts: Record<string, number>;
  packsOpened: number;
  soundEnabled: boolean;
  onInspectCard: (cardId: string) => void;
  onGoToBooster: () => void;
  onGoToMarket: () => void;
}

const FILTER_OPTIONS: { id: AlbumFilter; label: string }[] = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'owned', label: 'Odkryte' },
  { id: 'missing', label: 'Brakujące' },
  { id: 'duplicates', label: 'Duplikaty' },
  { id: 'fullart', label: 'Full Art ★' },
  { id: 'mythic', label: 'Mityczne ✦' },
  { id: 'christmas', label: 'Świąteczne' },
];

export function CollectionAlbum({
  cards,
  unlockedIds,
  counts,
  packsOpened,
  soundEnabled,
  onInspectCard,
  onGoToBooster,
  onGoToMarket,
}: CollectionAlbumProps) {
  const [filter, setFilter] = useState<AlbumFilter>('all');
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all');
  const [query, setQuery] = useState('');

  const seriesNames = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const card of cards) {
      if (!seen.has(card.setName)) {
        seen.add(card.setName);
        list.push(card.setName);
      }
    }
    return list;
  }, [cards]);

  const scopedCards = useMemo(
    () => (seriesFilter === 'all' ? cards : cards.filter((c) => c.setName === seriesFilter)),
    [cards, seriesFilter]
  );

  const scopedUnlockedCount = useMemo(
    () => scopedCards.filter((c) => (counts[c.id] ?? (unlockedIds.includes(c.id) ? 1 : 0)) > 0).length,
    [scopedCards, counts, unlockedIds]
  );

  const completionPct =
    scopedCards.length > 0 ? Math.round((scopedUnlockedCount / scopedCards.length) * 100) : 0;

  const stats = useMemo(() => {
    let totalCopies = 0;
    let totalValue = 0;
    for (const card of scopedCards) {
      const qty = counts[card.id] ?? (unlockedIds.includes(card.id) ? 1 : 0);
      totalCopies += qty;
      if (!card.nonSellable) {
        totalValue += qty * getCardMarketPrice(card).sell;
      }
    }
    return { totalCopies, totalValue };
  }, [scopedCards, counts, unlockedIds]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchesFilter = (card: TradingCard) => {
    const ownedCount = counts[card.id] ?? (unlockedIds.includes(card.id) ? 1 : 0);
    if (filter === 'owned' && ownedCount === 0) return false;
    if (filter === 'missing' && ownedCount > 0) return false;
    if (filter === 'duplicates' && ownedCount <= 1) return false;
    if (filter === 'fullart' && (!card.isFullArt || card.isMythic)) return false;
    if (filter === 'mythic' && !card.isMythic) return false;
    if (filter === 'christmas' && !card.nonSellable) return false;
    if (normalizedQuery) {
      const searchable = `${card.number} ${card.setName} ${
        ownedCount > 0 ? card.name : 'nieodkryta'
      } ${card.rarity}`.toLowerCase();
      if (!searchable.includes(normalizedQuery)) return false;
    }
    return true;
  };

  const visibleSeriesGroups = useMemo(() => {
    const targetNames = seriesFilter === 'all' ? seriesNames : [seriesFilter];
    return targetNames
      .map((name) => {
        const inSeries = cards.filter((c) => c.setName === name);
        const standard = inSeries.filter((c) => !c.isFullArt && matchesFilter(c));
        const fullArt = inSeries.filter((c) => c.isFullArt && !c.isMythic && matchesFilter(c));
        const mythic = inSeries.filter((c) => c.isMythic && matchesFilter(c));
        const ownedInSeries = inSeries.filter(
          (c) => (counts[c.id] ?? (unlockedIds.includes(c.id) ? 1 : 0)) > 0
        ).length;
        return {
          name,
          total: inSeries.length,
          owned: ownedInSeries,
          standard,
          fullArt,
          mythic,
        };
      })
      .filter((g) => g.standard.length > 0 || g.fullArt.length > 0 || g.mythic.length > 0);
  }, [seriesFilter, seriesNames, cards, counts, unlockedIds, filter, normalizedQuery]);

  const totalShown = visibleSeriesGroups.reduce(
    (sum, g) => sum + g.standard.length + g.fullArt.length + g.mythic.length,
    0
  );

  const renderCardSlot = (card: TradingCard) => {
    const ownedCount = counts[card.id] ?? (unlockedIds.includes(card.id) ? 1 : 0);
    const isUnlocked = ownedCount > 0;
    return (
      <div key={card.id} className="flex flex-col items-center">
        <PolandCard
          card={card}
          locked={!isUnlocked}
          size="sm"
          onClick={() => {
            playSoftClick(soundEnabled);
            if (isUnlocked) {
              onInspectCard(card.id);
            } else {
              onGoToBooster();
            }
          }}
        />
        <div className="mt-3 text-center">
          <div className="font-display text-base font-semibold text-[#f7f2e8]">
            {isUnlocked ? (
              <>
                {card.name}
                {ownedCount > 1 && (
                  <span className="ml-1.5 font-mono text-xs font-bold text-[#f3dc8a] tabular-nums">
                    ×{ownedCount}
                  </span>
                )}
              </>
            ) : (
              'Nieodkryta'
            )}
          </div>
          <div className="mt-0.5 text-xs text-[#9c968d] tabular-nums">
            {card.number}/{card.setTotal} ·{' '}
            {isUnlocked
              ? card.rarity
              : card.isMythic
                ? 'Mityczny Full Art'
                : card.isFullArt
                  ? 'Rzadka Full Art'
                  : 'Zamknięta w boosterze'}
          </div>
          {card.nonSellable && (
            <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#f3dc8a]/80">
              <Lock className="h-3 w-3" />
              Niesprzedawalna
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="animate-view-enter mx-auto flex w-full max-w-[1280px] flex-1 flex-col px-5 py-10 sm:py-14">
      <div className="flex flex-col justify-between gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-wider text-[#f3dc8a]/90">
            {seriesFilter === 'all' ? `${seriesNames.length} serie · Countryballs TCG` : seriesFilter}
          </p>
          <h1 className="font-display mt-1 text-[clamp(2rem,3.5vw,2.8rem)] font-bold tracking-tight text-[#f7f2e8] leading-tight">
            Album kolekcji
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#c4bdb2] tabular-nums">
            <span>
              Odkryte:{' '}
              <strong className="text-[#f7f2e8]">
                {scopedUnlockedCount}/{scopedCards.length}
              </strong>{' '}
              ({completionPct}%)
            </span>
            <span aria-hidden="true">·</span>
            <span>Egzemplarze: {stats.totalCopies} szt.</span>
            <span aria-hidden="true">·</span>
            <span>Wartość skupu: {formatCoins(stats.totalValue)} monet</span>
            <span aria-hidden="true">·</span>
            <span>Boostery: {packsOpened}</span>
          </div>
        </div>

        <div className="w-full sm:w-56">
          <div className="flex items-center justify-between text-xs text-[#9c968d] tabular-nums mb-1.5">
            <span>{seriesFilter === 'all' ? 'Postęp albumu' : 'Postęp serii'}</span>
            <span className="font-mono font-bold text-[#f3dc8a]">{completionPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#c81e2b] via-[#d4af37] to-[#f3dc8a] transition-all duration-500"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Series switcher */}
      <div className="mt-5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            playSoftClick(soundEnabled);
            setSeriesFilter('all');
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            seriesFilter === 'all'
              ? 'border-[#f3dc8a]/50 bg-[#f3dc8a]/15 text-[#f3dc8a]'
              : 'border-white/10 bg-[#151820] text-[#b8b1a6] hover:text-white'
          }`}
        >
          <span>Wszystkie serie</span>
          <span className="font-mono text-[10px] opacity-80 tabular-nums">({cards.length})</span>
        </button>
        {seriesNames.map((name) => {
          const inSet = cards.filter((c) => c.setName === name);
          const ownedInSet = inSet.filter(
            (c) => (counts[c.id] ?? (unlockedIds.includes(c.id) ? 1 : 0)) > 0
          ).length;
          const active = seriesFilter === name;
          return (
            <button
              key={name}
              type="button"
              onClick={() => {
                playSoftClick(soundEnabled);
                setSeriesFilter(name);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[#f3dc8a]/50 bg-[#232b3d] text-[#f3dc8a]'
                  : 'border-white/10 bg-[#151820] text-[#b8b1a6] hover:text-white'
              }`}
            >
              <span>{name}</span>
              <span className="font-mono text-[10px] opacity-80 tabular-nums">
                {ownedInSet}/{inSet.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive filter & search bar */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#151820] p-1 self-start">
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
                className={`inline-flex items-center rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] ${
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

        <label className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a847b]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj po nazwie lub numerze..."
            className="h-9 w-full rounded-lg border border-white/12 bg-[#151820] pl-9 pr-3 text-xs text-[#f7f2e8] placeholder:text-[#7c766d] focus:border-[#f3dc8a]/50 focus:outline-none"
          />
        </label>
      </div>

      {totalShown === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#14171f]/75 px-6 py-16 text-center">
          <p className="font-display text-xl font-semibold text-[#f7f2e8]">
            Brak kart pasujących do filtra
          </p>
          <button
            type="button"
            onClick={() => {
              playSoftClick(soundEnabled);
              setFilter('all');
              setSeriesFilter('all');
              setQuery('');
            }}
            className="mt-5 inline-flex min-h-[40px] items-center rounded-lg border border-[#f3dc8a]/35 bg-[#1a1f29] px-5 py-2 text-xs font-semibold text-[#f3dc8a] hover:bg-[#f3dc8a]/12 cursor-pointer"
          >
            Wyczyść filtry
          </button>
        </div>
      ) : (
        <div className="mt-10 flex flex-col gap-16">
          {visibleSeriesGroups.map((group) => (
            <div key={group.name}>
              {seriesFilter === 'all' && (
                <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2 border-b border-white/10 pb-3">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#f7f2e8]">
                    {group.name}
                  </h2>
                  <span className="font-mono text-xs text-[#f3dc8a]/90 tabular-nums">
                    Odkryte: {group.owned}/{group.total}
                  </span>
                </div>
              )}

              {/* Standard Cards Row */}
              {group.standard.length > 0 && (
                <div>
                  <h3 className="font-display text-lg font-semibold tracking-wide text-[#e8e1d5]">
                    Karty podstawowe ({group.standard.length})
                  </h3>
                  <div className="mt-6 grid grid-cols-1 place-items-center gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                    {group.standard.map(renderCardSlot)}
                  </div>
                </div>
              )}

              {/* Rare Full Art Row */}
              {group.fullArt.length > 0 && (
                <div
                  className={`${
                    group.standard.length > 0 ? 'mt-12 border-t border-white/8 pt-10' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold tracking-wide text-[#f3dc8a]">
                      Rzadkie karty Full Art ({group.fullArt.length})
                    </h3>
                    <span className="text-xs text-[#9c968d] tabular-nums">
                      {CARDS_PER_BOOSTER} kart w boosterze · 35% na Full Art w ostatniej karcie
                    </span>
                  </div>
                  <div className="mt-6 grid grid-cols-1 place-items-center gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {group.fullArt.map(renderCardSlot)}
                  </div>
                </div>
              )}

              {/* Mythic Full Art Row */}
              {group.mythic.length > 0 && (
                <div
                  className={`${
                    group.standard.length > 0 || group.fullArt.length > 0
                      ? 'mt-12 border-t border-fuchsia-300/18 pt-10'
                      : ''
                  }`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold tracking-wide bg-gradient-to-r from-[#fff0b3] via-[#d8b4fe] to-[#7dd3fc] bg-clip-text text-transparent">
                      Mityczne karty Full Art ({group.mythic.length})
                    </h3>
                    <span className="text-xs text-[#c4b5fd]/85 tabular-nums">
                      ✦ 6% szans w ostatniej karcie boostera
                    </span>
                  </div>
                  <div className="mt-6 grid grid-cols-1 place-items-center gap-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {group.mythic.map(renderCardSlot)}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Bottom Actions */}
      <div className="mt-12 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            playSoftClick(soundEnabled);
            onGoToBooster();
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#c81e2b] px-6 py-2.5 text-sm font-semibold text-[#fffaf5] shadow-[0_10px_24px_-8px_rgba(200,30,43,0.55)] transition-all hover:bg-[#dc2634] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PackageOpen className="h-4 w-4" />
          {unlockedIds.length < cards.length ? 'Otwórz booster' : 'Otwórz booster ponownie'}
        </button>
        <button
          type="button"
          onClick={() => {
            playSoftClick(soundEnabled);
            onGoToMarket();
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#f3dc8a]/35 bg-[#181c26] px-6 py-2.5 text-sm font-semibold text-[#f3dc8a] transition-colors hover:bg-[#f3dc8a]/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Store className="h-4 w-4" />
          Rynek kart
        </button>
      </div>
    </section>
  );
}
