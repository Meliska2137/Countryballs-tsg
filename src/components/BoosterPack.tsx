import { useState, useRef, useEffect, type PointerEvent } from 'react';
import { Scissors, ShieldAlert } from 'lucide-react';
import type { TradingCard } from '../data/cards';
import { CardBackEmblem } from './EnergyIcon';

interface BoosterPackProps {
  card: TradingCard;
  setCount: number;
  packSize?: number;
  variant?: 'ww2' | 'modern' | 'christmas';
  seriesLabel?: string;
  currencyShortLabel?: string;
  blockedTooltip?: string;
  isTearing: boolean;
  autoRipTrigger: number;
  canOpen?: boolean;
  onTearComplete: () => void;
  onBlockedAttempt?: () => void;
  onRustle?: () => void;
  onTearTick?: (progress: number) => void;
}

export function BoosterPack({
  card,
  setCount,
  packSize = 5,
  variant = 'ww2',
  seriesLabel = 'Seria Pierwsza',
  currencyShortLabel = 'Brak monet',
  blockedTooltip = 'Brakuje monet na ten booster',
  isTearing,
  autoRipTrigger,
  canOpen = true,
  onTearComplete,
  onBlockedAttempt,
  onRustle,
  onTearTick,
}: BoosterPackProps) {
  const isModern = variant === 'modern';
  const isChristmas = variant === 'christmas';
  const crimpClass = isChristmas ? 'foil-crimp-xmas' : isModern ? 'foil-crimp-soon' : 'foil-crimp';
  const bodyClass = isChristmas ? 'pack-foil-body-xmas' : isModern ? 'pack-foil-body-soon' : 'pack-foil-body';
  const packRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const hasRustledRef = useRef(false);
  const lastTickRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const handledTriggerRef = useRef(0);
  const [imgError, setImgError] = useState(false);

  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, px: 50, py: 40, hovered: false });
  const [dragging, setDragging] = useState(false);
  const [autoRipping, setAutoRipping] = useState(false);
  const [tearProgress, setTearProgress] = useState(0);

  // Reset image error fallback when switching between booster series covers
  useEffect(() => {
    setImgError(false);
  }, [card.imageUrl]);

  // Run automated left-to-right zipper rip when user clicks "Otwórz booster"
  useEffect(() => {
    if (autoRipTrigger === 0 || autoRipTrigger === handledTriggerRef.current || isTearing) {
      return;
    }
    if (!canOpen) {
      handledTriggerRef.current = autoRipTrigger;
      onBlockedAttempt?.();
      return;
    }
    handledTriggerRef.current = autoRipTrigger;
    setAutoRipping(true);
    setTilt({ rotateX: 0, rotateY: 0, px: 50, py: 40, hovered: false });

    const duration = 360;
    const startTime = performance.now();
    let localLastTick = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const raw = Math.min(elapsed / duration, 1);
      // Fast snap-accelerate easing like a real foil zip
      const eased = 1 - Math.pow(1 - raw, 2.2);
      setTearProgress(eased);

      if (eased - localLastTick >= 0.14) {
        localLastTick = eased;
        onTearTick?.(eased);
      }

      if (raw < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setAutoRipping(false);
        setTearProgress(1);
        onTearComplete();
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [autoRipTrigger, isTearing, canOpen, onBlockedAttempt, onTearComplete, onTearTick]);

  const handlePackMove = (e: PointerEvent<HTMLDivElement>) => {
    if (isTearing || dragging || autoRipping || !packRef.current) return;
    const rect = packRef.current.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const y = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);
    setTilt({
      rotateY: (x - 0.5) * 18,
      rotateX: (0.5 - y) * 14,
      px: x * 100,
      py: y * 100,
      hovered: true,
    });
  };

  const handlePackEnter = () => {
    if (!isTearing && !autoRipping && !hasRustledRef.current) {
      hasRustledRef.current = true;
      onRustle?.();
    }
  };

  const handlePackLeave = () => {
    hasRustledRef.current = false;
    setTilt({ rotateX: 0, rotateY: 0, px: 50, py: 40, hovered: false });
  };

  const updateTearFromPointer = (clientX: number) => {
    if (!stripRef.current) return;
    const rect = stripRef.current.getBoundingClientRect();
    const progress = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    setTearProgress(progress);

    if (Math.abs(progress - lastTickRef.current) >= 0.12) {
      lastTickRef.current = progress;
      onTearTick?.(progress);
    }

    if (progress >= 0.86) {
      setDragging(false);
      setTearProgress(1);
      onTearComplete();
    }
  };

  const handleStripPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (isTearing || autoRipping) return;
    if (!canOpen) {
      e.stopPropagation();
      onBlockedAttempt?.();
      return;
    }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    lastTickRef.current = 0;
    updateTearFromPointer(e.clientX);
  };

  const handleStripPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || isTearing || autoRipping) return;
    e.stopPropagation();
    updateTearFromPointer(e.clientX);
  };

  const handleStripPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.stopPropagation();
    setDragging(false);
    if (tearProgress < 0.86) {
      setTearProgress(0);
      lastTickRef.current = 0;
    }
  };

  const isRippingActive = dragging || autoRipping;

  return (
    <div
      ref={packRef}
      className={`perspective-1200 relative flex h-[448px] w-[320px] sm:h-[487px] sm:w-[348px] items-center justify-center select-none ${
        !isTearing && !tilt.hovered && !isRippingActive ? 'pack-float' : ''
      }`}
      onPointerMove={handlePackMove}
      onPointerEnter={handlePackEnter}
      onPointerLeave={handlePackLeave}
    >
      {/* Inner foil wrapper + emerging card sized identically to the stage */}
      <div
        className={`preserve-3d relative flex h-[440px] w-[284px] sm:h-[488px] sm:w-[314px] items-center justify-center ${
          isRippingActive ? 'animate-pack-tension' : ''
        }`}
        style={{
          transform:
            isTearing || isRippingActive
              ? 'rotateX(0deg) rotateY(0deg)'
              : `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
          transition: tilt.hovered
            ? 'transform 100ms ease-out'
            : 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* LAYER 1: Inner metallic foil BACK wall (behind the emerging card!) */}
        {isTearing && (
          <div
            className="animate-pack-retire pointer-events-none absolute top-[46px] left-0 z-10 h-[calc(100%-46px)] w-full overflow-hidden rounded-b-[6px] border-x border-b border-[#f3dc8a]/25 shadow-inner"
            aria-hidden="true"
          >
            <div className="foil-inner-lining jagged-top-edge h-full w-full opacity-95" />
            {/* Deep interior shadow gradient */}
            <div
              className={`pointer-events-none absolute inset-0 ${
                isChristmas
                  ? 'bg-[linear-gradient(180deg,rgba(255,244,210,0.62)_0%,rgba(22,88,58,0.5)_24%,rgba(36,10,14,0.88)_65%)]'
                  : isModern
                    ? 'bg-[linear-gradient(180deg,rgba(210,228,255,0.58)_0%,rgba(28,44,76,0.52)_22%,rgba(10,12,18,0.9)_65%)]'
                    : 'bg-[linear-gradient(180deg,rgba(255,235,175,0.65)_0%,rgba(140,22,34,0.45)_22%,rgba(14,10,12,0.88)_65%)]'
              }`}
            />
          </div>
        )}

        {/* LAYER 2: Blinding light shaft erupting out of the torn pouch */}
        {isTearing && (
          <div
            className="animate-light-shaft pointer-events-none absolute bottom-[36%] left-1/2 z-[15] h-[440px] w-[340px] origin-bottom"
            style={{
              background: isChristmas
                ? 'radial-gradient(ellipse 52% 90% at 50% 100%, rgba(255,250,232,0.94) 0%, rgba(243,210,115,0.65) 28%, rgba(30,130,86,0.36) 56%, transparent 82%)'
                : isModern
                  ? 'radial-gradient(ellipse 52% 90% at 50% 100%, rgba(255,250,230,0.92) 0%, rgba(140,185,255,0.62) 30%, rgba(36,64,120,0.34) 58%, transparent 82%)'
                  : 'radial-gradient(ellipse 52% 90% at 50% 100%, rgba(255,248,215,0.92) 0%, rgba(243,210,110,0.68) 28%, rgba(200,30,43,0.34) 58%, transparent 82%)',
              filter: 'blur(8px)',
            }}
            aria-hidden="true"
          />
        )}

        {/* LAYER 3: ACTUAL 5-CARD STACK sliding physically UP out from inside the torn wrapper */}
        {isTearing && (
          <div
            className="animate-card-pull pointer-events-none absolute z-20 flex h-[448px] w-[320px] sm:h-[487px] sm:w-[348px] items-center justify-center"
            aria-hidden="true"
          >
            {packSize >= 3 && (
              <div className="absolute inset-0 translate-x-2 -translate-y-2 rotate-[3deg] rounded-[18px] opacity-75 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.75)]">
                <CardBackEmblem />
              </div>
            )}
            {packSize >= 2 && (
              <div className="absolute inset-0 -translate-x-2 -translate-y-1 rotate-[-2.5deg] rounded-[18px] opacity-85 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.75)]">
                <CardBackEmblem />
              </div>
            )}
            <div className="relative flex h-full w-full items-center justify-center rounded-[18px] shadow-[0_26px_64px_-12px_rgba(0,0,0,0.85),0_0_46px_-4px_rgba(243,220,138,0.48)]">
              <CardBackEmblem />
            </div>
          </div>
        )}

        {/* LAYER 4: Soft golden seam glow bleeding out WHILE ripping the strip */}
        {!isTearing && tearProgress > 0.04 && (
          <div
            className="pointer-events-none absolute top-[34px] left-0 z-[25] h-[34px] transition-opacity duration-75"
            style={{
              width: `${Math.min(tearProgress * 100 + 8, 100)}%`,
              opacity: Math.min(tearProgress * 1.1, 1),
              background:
                'radial-gradient(ellipse at 65% 50%, rgba(255,247,210,0.95) 0%, rgba(243,210,110,0.65) 45%, rgba(200,30,43,0) 80%)',
              filter: 'blur(6px)',
            }}
            aria-hidden="true"
          />
        )}

        {/* LAYER 5: TOP CRIMP + TEAR STRIP (pivots on right hinge so left edge peels up first as you drag right) */}
        <div
          className={`absolute top-0 left-0 z-40 h-[56px] w-full origin-right ${
            isTearing ? 'animate-tear-top-3d pointer-events-none' : ''
          }`}
          style={
            !isTearing && tearProgress > 0
              ? {
                  transform: `translate3d(${tearProgress * 12}px, ${-tearProgress * 9}px, ${tearProgress * 12}px) rotateZ(${tearProgress * 10}deg) rotateX(${-tearProgress * 16}deg)`,
                  transition: dragging || autoRipping ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                }
              : undefined
          }
        >
          {/* Upper metallic crimp edge */}
          <div
            className={`${crimpClass} h-[34px] w-full rounded-t-[6px] border-x border-t border-[#f3dc8a]/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]`}
          >
            <div className="h-full w-full bg-[linear-gradient(90deg,rgba(0,0,0,0.35),rgba(255,255,255,0.16)_30%,transparent_55%,rgba(255,255,255,0.18)_78%,rgba(0,0,0,0.4))]" />
          </div>

          {/* Perforated tear channel */}
          <div
            ref={stripRef}
            onPointerDown={handleStripPointerDown}
            onPointerMove={handleStripPointerMove}
            onPointerUp={handleStripPointerUp}
            onPointerCancel={handleStripPointerUp}
            className={`group relative flex h-[22px] w-full touch-none items-center overflow-visible border-x border-[#f3dc8a]/40 ${
              isChristmas ? 'bg-[#0c3121]' : isModern ? 'bg-[#121a2a]' : 'bg-[#480a12]'
            } ${
              canOpen ? 'cursor-ew-resize' : 'cursor-not-allowed opacity-85'
            }`}
            title={canOpen ? 'Przeciągnij w prawo, aby rozerwać booster' : blockedTooltip}
            role="slider"
            aria-label="Przeciągnij w prawo, aby rozerwać opakowanie boostera"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(tearProgress * 100)}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
                e.preventDefault();
                if (!canOpen) {
                  onBlockedAttempt?.();
                  return;
                }
                onTearComplete();
              }
            }}
          >
            {/* Dashed perforation line */}
            <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 border-t-2 border-dashed border-[#f3dc8a]/60" />

            {/* Molten golden rip highlight bar */}
            <div
              className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#d4af37] via-[#fff9df] to-[#f3dc8a] opacity-95 shadow-[0_0_20px_rgba(243,220,138,0.95)]"
              style={{
                width: `${tearProgress * 100}%`,
                transition: dragging || autoRipping ? 'none' : 'width 180ms ease-out',
              }}
            />

            {/* Blazing leading spark flare along the exact rip edge */}
            {!isTearing && tearProgress > 0.02 && tearProgress < 0.99 && (
              <div
                className="pointer-events-none absolute top-1/2 z-20 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  left: `${tearProgress * 100}%`,
                  background:
                    'radial-gradient(circle, #ffffff 0%, #fff1b8 38%, rgba(235,168,38,0.75) 68%, transparent 100%)',
                  boxShadow: '0 0 24px 6px rgba(255,220,115,0.85)',
                }}
              />
            )}

            {/* Subtle tear prompt inside strip */}
            {!isTearing && tearProgress < 0.14 && (
              <div className="pointer-events-none relative z-10 flex w-full items-center justify-between px-2.5 text-[10px] font-semibold tracking-wider text-[#f3dc8a] uppercase">
                <span className="inline-flex items-center gap-1">
                  <Scissors className="h-3 w-3" />
                  {canOpen ? 'Rozerwij' : currencyShortLabel}
                </span>
                <span className="tracking-widest opacity-80">{canOpen ? '→→→' : '—'}</span>
              </div>
            )}
          </div>
        </div>

        {/* LAYER 6: MAIN FRONT PACK BODY (shows jagged torn top lip when ripped & retires after card emerges) */}
        <div
          className={`${bodyClass} absolute top-[55px] left-0 z-30 flex h-[calc(100%-55px)] w-full flex-col overflow-hidden rounded-b-[6px] border-x border-b border-[#f3dc8a]/35 ${
            isChristmas
              ? 'shadow-[0_32px_70px_-14px_rgba(0,0,0,0.85),0_0_52px_-12px_rgba(32,148,96,0.45)]'
              : isModern
                ? 'shadow-[0_32px_70px_-14px_rgba(0,0,0,0.85),0_0_48px_-14px_rgba(74,118,200,0.42)]'
                : 'shadow-[0_32px_70px_-14px_rgba(0,0,0,0.85),0_0_48px_-14px_rgba(200,30,43,0.4)]'
          } ${
            isTearing ? 'animate-pack-retire pointer-events-none' : ''
          }`}
        >
          {/* Thin bright jagged torn foil rim visible right when opened */}
          {isTearing && (
            <div
              className="pointer-events-none absolute inset-x-0 -top-[2px] z-30 h-[18px] bg-gradient-to-b from-[#f6e6b8] via-[#d4af37]/70 to-transparent opacity-90 jagged-top-edge"
              aria-hidden="true"
            />
          )}

          {/* Decorative brass border inset */}
          <div className="pointer-events-none absolute inset-x-3 top-3 bottom-10 rounded-[5px] border border-[#f3dc8a]/30" />

          {/* Sweeping foil glint */}
          {!isTearing && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="pack-glint h-[180%] w-[38%] -translate-y-[20%] bg-gradient-to-r from-transparent via-white/35 to-transparent" />
            </div>
          )}

          {/* Pointer specular highlight */}
          <div
            className="pointer-events-none absolute inset-0 z-20"
            style={{
              background: `radial-gradient(circle at ${tilt.px}% ${tilt.py}%, rgba(255,244,210,${
                tilt.hovered ? 0.28 : 0.08
              }) 0%, rgba(255,255,255,0) 60%)`,
            }}
          />

          {/* Top Foil Wordmark */}
          <div className="relative z-10 flex flex-col items-center pt-5 text-center">
            <span className="text-[10px] font-semibold tracking-[0.26em] text-[#f3dc8a] uppercase">
              {card.setName}
            </span>
            <h2 className="font-display mt-0.5 text-[30px] sm:text-[34px] font-bold tracking-tight text-[#fff9ee] leading-none drop-shadow-[0_3px_10px_rgba(0,0,0,0.65)]">
              Countryballs
            </h2>
            <div className="mt-1.5 flex items-center gap-2 text-[10px] font-semibold tracking-[0.2em] text-[#f3dc8a]/90 uppercase">
              <span className="h-[1px] w-6 bg-[#f3dc8a]/60" />
              <span>{seriesLabel}</span>
              <span className="h-[1px] w-6 bg-[#f3dc8a]/60" />
            </div>
          </div>

          {/* Center Artwork Showcase */}
          <div className="relative z-10 flex flex-1 items-center justify-center px-3 py-2">
            <div
              className="pointer-events-none absolute h-[200px] w-[200px] rounded-full opacity-80"
              style={{
                background: isChristmas
                  ? 'radial-gradient(circle, rgba(255,248,225,0.9) 0%, rgba(243,220,138,0.34) 44%, rgba(28,110,72,0) 72%)'
                  : isModern
                    ? 'radial-gradient(circle, rgba(225,240,255,0.85) 0%, rgba(120,165,240,0.3) 42%, rgba(28,44,82,0) 72%)'
                    : 'radial-gradient(circle, rgba(255,240,210,0.85) 0%, rgba(243,220,138,0.28) 42%, rgba(168,24,38,0) 72%)',
              }}
            />

            {imgError ? (
              <div className="flex flex-col items-center gap-2 text-[#f3dc8a]">
                <ShieldAlert className="h-10 w-10" />
                <span className="font-display text-xl font-bold">{card.name}</span>
              </div>
            ) : (
              <img
                src={card.imageUrl}
                alt={`Okładka boostera — ${card.name}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                draggable={false}
                className="relative z-10 max-h-[215px] sm:max-h-[238px] w-auto object-contain rounded-xl drop-shadow-[0_14px_24px_rgba(0,0,0,0.72)]"
              />
            )}
          </div>

          {/* Bottom Pack Info */}
          <div className="relative z-10 flex flex-col items-center pb-4 text-center">
            <span className="font-display text-[17px] font-semibold tracking-wide text-[#f3dc8a] drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
              {card.setName}
            </span>
            <span className="mt-0.5 text-[11px] font-medium text-[#f4ede2]/80">
              {packSize} {packSize === 1 ? 'losowa karta' : packSize >= 2 && packSize <= 4 ? 'losowe karty' : 'losowych kart'} · {setCount} do zebrania
            </span>
          </div>

          {/* Bottom metallic crimp seal */}
          <div
            className={`${crimpClass} relative z-10 h-[32px] w-full border-t border-[#f3dc8a]/30`}
          >
            <div className="h-full w-full bg-[linear-gradient(90deg,rgba(0,0,0,0.38),rgba(255,255,255,0.16)_30%,transparent_55%,rgba(255,255,255,0.16)_78%,rgba(0,0,0,0.4))]" />
          </div>
        </div>
      </div>
    </div>
  );
}
