import { useState, useEffect, useCallback } from 'react';
import {
  RotateCw,
  PackageOpen,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Store,
  Tag,
  Layers,
  Lock,
} from 'lucide-react';
import type { TradingCard } from '../data/cards';
import { getCardMarketPrice, formatCoins } from '../data/economy';
import { PolandCard } from './PolandCard';
import { EnergyIcon } from './EnergyIcon';
import { playCardFlip, playSoftClick } from '../utils/sound';

interface CardInspectorProps {
  cards: TradingCard[];
  selectedCardId: string;
  unlockedIds: string[];
  counts: Record<string, number>;
  soundEnabled: boolean;
  onSelectCard: (cardId: string) => void;
  onSellCard: (card: TradingCard, price: number) => void;
  onGoToBooster: () => void;
  onGoToMarket: () => void;
  onGoToCollection?: () => void;
}

export function CardInspector({
  cards,
  selectedCardId,
  unlockedIds,
  counts,
  soundEnabled,
  onSelectCard,
  onSellCard,
  onGoToBooster,
  onGoToMarket,
  onGoToCollection,
}: CardInspectorProps) {
  const [flipped, setFlipped] = useState(false);

  const currentIdx = Math.max(
    0,
    cards.findIndex((c) => c.id === selectedCardId)
  );
  const card = cards[currentIdx] ?? cards[0];
  const ownedCount = counts[card.id] ?? (unlockedIds.includes(card.id) ? 1 : 0);
  const unlocked = ownedCount > 0;
  const price = getCardMarketPrice(card);

  useEffect(() => {
    setFlipped(false);
  }, [selectedCardId]);

  const handleFlip = useCallback(() => {
    if (!unlocked) return;
    playCardFlip(soundEnabled);
    setFlipped((prev) => !prev);
  }, [unlocked, soundEnabled]);

  const goPrev = useCallback(() => {
    playSoftClick(soundEnabled);
    const prevIdx = (currentIdx - 1 + cards.length) % cards.length;
    onSelectCard(cards[prevIdx].id);
  }, [currentIdx, cards, onSelectCard, soundEnabled]);

  const goNext = useCallback(() => {
    playSoftClick(soundEnabled);
    const nextIdx = (currentIdx + 1) % cards.length;
    onSelectCard(cards[nextIdx].id);
  }, [currentIdx, cards, onSelectCard, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if ((e.key === ' ' || e.key === 'f' || e.key === 'F') && unlocked) {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        handleFlip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goPrev, goNext, handleFlip, unlocked]);

  return (
    <section className="animate-view-enter mx-auto flex w-full max-w-[1120px] flex-1 flex-col justify-center px-5 py-8 sm:py-12">
      {/* Sleek single-row card navigator */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Poprzednia karta"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-[#161a22] text-[#d9d2c7] transition-colors hover:border-white/30 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <select
            aria-label="Wybierz kartę"
            value={card.id}
            onChange={(e) => {
              playSoftClick(soundEnabled);
              onSelectCard(e.target.value);
            }}
            className="h-10 min-w-[210px] max-w-[290px] rounded-lg border border-white/12 bg-[#161a22] px-3 text-xs sm:text-sm font-semibold text-[#f7f2e8] focus:border-[#f3dc8a]/60 focus:outline-none cursor-pointer"
          >
            {cards.map((item) => {
              const isOwned = unlockedIds.includes(item.id);
              const qty = counts[item.id] ?? 0;
              return (
                <option key={item.id} value={item.id}>
                  {item.number} · {isOwned ? `${item.isMythic ? '✦ ' : item.isFullArt ? '★ ' : ''}${item.name} (×${qty})` : item.isMythic ? '✦ Nieodkryta Mityczna' : item.isFullArt ? '★ Nieodkryta Full Art' : 'Nieodkryta'}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            onClick={goNext}
            aria-label="Następna karta"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-[#161a22] text-[#d9d2c7] transition-colors hover:border-white/30 hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#9c968d] tabular-nums">
          <span>
            Karta {currentIdx + 1} z {cards.length}
          </span>
          {onGoToCollection && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  playSoftClick(soundEnabled);
                  onGoToCollection();
                }}
                className="inline-flex items-center gap-1.5 font-medium text-[#f3dc8a] hover:text-[#fff0a8] transition-colors cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" />
                Album
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
        {/* Left: Interactive 3D Card with museum pedestal light */}
        <div className="relative flex flex-col items-center lg:col-span-5">
          <div
            className="pedestal-glow pointer-events-none absolute -inset-6 -z-10 rounded-full blur-2xl"
            aria-hidden="true"
          />
          <PolandCard
            card={card}
            flipped={flipped}
            locked={!unlocked}
            size="lg"
            onClick={unlocked ? handleFlip : undefined}
          />
          {unlocked && (
            <button
              type="button"
              onClick={handleFlip}
              className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/14 bg-[#1c2029] px-5 py-2 text-sm font-medium text-[#f4efe6] transition-colors hover:bg-[#272c38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCw className="h-4 w-4" />
              {flipped ? 'Pokaż przód karty' : 'Pokaż rewers karty'}
            </button>
          )}
        </div>

        {/* Right: Clean unboxed Card Specification */}
        <div className="flex flex-col lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#f3dc8a]/90 tabular-nums">
            <span>{card.setName}</span>
            <span aria-hidden="true">·</span>
            <span>Nr {card.number}/{card.setTotal}</span>
            <span aria-hidden="true">·</span>
            <span className={card.isMythic ? 'text-fuchsia-200 font-semibold' : undefined}>
              {card.isMythic ? '✦ Mityczny Full Art' : card.isFullArt ? '★ Rzadka Full Art' : card.rarity}
            </span>
            {card.nonSellable && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                  <Lock className="h-3 w-3" />
                  Niesprzedawalna
                </span>
              </>
            )}
          </div>

          <h1 className="font-display mt-2 text-[clamp(2.2rem,4vw,3.4rem)] font-bold tracking-tight text-[#f7f2e8] leading-[1.06] text-balance">
            {unlocked ? card.name : 'Nieodkryta karta'}
          </h1>

          <p className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-[#cac3b8]">
            {unlocked
              ? card.lore
              : `Otwórz booster ${card.setName}${card.nonSellable ? '' : ' lub odwiedź rynek kart'}, aby odkryć ilustrację, ataki i pełną charakterystykę tej karty.`}
          </p>

          {/* Core Stats Strip (unboxed, hairline divider) */}
          <div className="mt-7 grid grid-cols-3 gap-4 border-y border-white/10 py-5 tabular-nums">
            <div>
              <div className="text-xs text-[#9c968d]">Punkty życia</div>
              <div className="font-mono mt-1 text-xl font-bold text-[#f7f2e8]">
                {unlocked ? `${card.hp} HP` : '---'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9c968d]">Typ</div>
              <div className="mt-1 flex items-center gap-2 text-base font-semibold text-[#f7f2e8]">
                <EnergyIcon type={card.type} size={18} />
                <span>{unlocked ? card.typeLabel : '---'}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#9c968d]">W kolekcji</div>
              <div className="mt-1 text-base font-semibold text-[#f7f2e8] tabular-nums">
                {unlocked ? `${ownedCount} szt.` : '0 szt.'}
              </div>
              <div className="mt-0.5 text-xs text-[#9c968d] tabular-nums">
                {card.nonSellable
                  ? 'Karta limitowana · Niesprzedawalna'
                  : `Skup ${formatCoins(price.sell)} · Sklep ${formatCoins(price.buy)}`}
              </div>
            </div>
          </div>

          {/* Attacks List */}
          {unlocked && (
            <div className="mt-6 space-y-5">
              <h2 className="font-display text-lg font-semibold tracking-wide text-[#f3dc8a]">
                Ataki
              </h2>
              {card.attacks.map((attack) => (
                <div
                  key={attack.id}
                  className="border-b border-white/8 pb-4 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {attack.cost.map((costType, idx) => (
                        <EnergyIcon key={`${attack.id}-${idx}`} type={costType} size={18} />
                      ))}
                      <span className="font-display ml-1 text-lg font-bold text-[#f7f2e8]">
                        {attack.name}
                      </span>
                    </div>
                    <span className="font-mono text-lg font-bold tabular-nums text-[#ef535f]">
                      {attack.damage}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#beb7ac]">
                    {attack.description}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playSoftClick(soundEnabled);
                onGoToBooster();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#c81e2b] px-6 py-2.5 text-sm font-semibold text-[#fffaf5] shadow-[0_10px_24px_-8px_rgba(200,30,43,0.55)] transition-all hover:bg-[#dc2634] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {unlocked ? (
                <>
                  <PackageOpen className="h-4 w-4" />
                  Otwórz kolejny booster
                </>
              ) : (
                <>
                  <ArrowLeft className="h-4 w-4" />
                  Wróć do boostera
                </>
              )}
            </button>

            {unlocked && !card.nonSellable && (
              <button
                type="button"
                onClick={() => onSellCard(card, price.sell)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-5 py-2.5 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <Tag className="h-4 w-4" />
                Sprzedaj · +{formatCoins(price.sell)}
              </button>
            )}
            {unlocked && card.nonSellable && (
              <span className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-300/25 bg-[#1b1a16]/90 px-4 py-2.5 text-sm font-semibold text-[#f3dc8a]/90 whitespace-nowrap shrink-0">
                <Lock className="h-4 w-4" />
                Niesprzedawalna
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                playSoftClick(soundEnabled);
                onGoToMarket();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#f3dc8a]/35 bg-[#181c26] px-5 py-2.5 text-sm font-semibold text-[#f3dc8a] transition-colors hover:bg-[#f3dc8a]/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3dc8a] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Store className="h-4 w-4" />
              Rynek kart
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
