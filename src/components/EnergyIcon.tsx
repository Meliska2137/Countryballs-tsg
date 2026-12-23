import type { EnergyType } from '../data/cards';

interface EnergyIconProps {
  type: EnergyType;
  size?: number;
}

export function EnergyIcon({ type, size = 18 }: EnergyIconProps) {
  if (type === 'courage') {
    return (
      <span
        className="inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#e0323f] to-[#8a111a] shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_1px_2px_rgba(0,0,0,0.4)] shrink-0"
        style={{ width: size, height: size }}
        aria-label="Energia Odwagi"
        title="Odwaga"
      >
        <svg
          width={Math.round(size * 0.62)}
          height={Math.round(size * 0.62)}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2.5C12.8 6.4 16.5 8.5 16.5 13C16.5 16.5 14.5 19.5 12 21.5C9.5 19.5 7.5 16.5 7.5 13C7.5 10.6 8.8 8.7 10.2 7.2C10 9 10.9 10.3 11.9 10.7C11.1 7.8 11.3 4.8 12 2.5Z"
            fill="#fff8ec"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#c9d2df] to-[#525d6e] shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_1px_2px_rgba(0,0,0,0.4)] shrink-0"
      style={{ width: size, height: size }}
      aria-label="Energia Stali"
      title="Stal"
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 3L20 6.2V11.8C20 16.2 16.6 19.8 12 21C7.4 19.8 4 16.2 4 11.8V6.2L12 3Z"
          fill="#1b222c"
        />
        <path d="M12 6V18" stroke="#f5efe6" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M7.5 10.5H16.5" stroke="#f5efe6" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function CardBackEmblem({ compact = false }: { compact?: boolean }) {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[inherit] bg-[#161a24] p-2.5 select-none">
      {/* Metallic brass rim */}
      <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[10px] border-2 border-[#d4af37]/80 bg-[radial-gradient(ellipse_at_center,#9c1925_0%,#4e0d15_46%,#141824_100%)]">
        {/* Diagonal hairline compass grid */}
        <svg
          className="absolute inset-0 h-full w-full opacity-25"
          viewBox="0 0 250 350"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <pattern id="back-diamond" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M14 0L28 14L14 28L0 14Z" fill="none" stroke="#f3dc8a" strokeWidth="0.6" />
            </pattern>
          </defs>
          <rect width="250" height="350" fill="url(#back-diamond)" />
          <circle cx="125" cy="175" r="98" fill="none" stroke="#f3dc8a" strokeWidth="1.2" />
          <circle cx="125" cy="175" r="82" fill="none" stroke="#f3dc8a" strokeWidth="0.6" strokeDasharray="4 4" />
        </svg>

        {/* Outer corner ornaments */}
        <div className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#f3dc8a]/35" />

        {/* Center Countryballs globe/crest */}
        <div
          className={`relative z-10 flex items-center justify-center rounded-full border-2 border-[#f3dc8a]/90 bg-[#151822] shadow-[0_12px_32px_rgba(0,0,0,0.6),inset_0_0_24px_rgba(200,30,43,0.45)] ${
            compact ? 'h-16 w-16' : 'h-28 w-28'
          }`}
        >
          <svg
            viewBox="0 0 100 100"
            className={compact ? 'h-12 w-12' : 'h-22 w-22'}
            aria-hidden="true"
          >
            {/* Inner crimson/ivory half-globe */}
            <circle cx="50" cy="50" r="38" fill="#181c26" stroke="#d4af37" strokeWidth="2.5" />
            <path d="M12 50 A38 38 0 0 1 88 50 Z" fill="#c81e2b" />
            <path d="M12 50 A38 38 0 0 0 88 50 Z" fill="#f4efe6" />
            <line x1="12" y1="50" x2="88" y2="50" stroke="#181c26" strokeWidth="5" />
            {/* Center brass compass star */}
            <circle cx="50" cy="50" r="14" fill="#181c26" stroke="#f3dc8a" strokeWidth="2.5" />
            <path
              d="M50 38L53 47L62 50L53 53L50 62L47 53L38 50L47 47Z"
              fill="#f3dc8a"
            />
          </svg>
        </div>

        {/* Bottom & top mirrored wordmark */}
        {!compact && (
          <>
            <span className="font-display absolute top-6 text-xs font-semibold tracking-[0.22em] text-[#f3dc8a]/90 uppercase">
              Countryballs
            </span>
            <span className="font-display absolute bottom-6 rotate-180 text-xs font-semibold tracking-[0.22em] text-[#f3dc8a]/90 uppercase">
              Countryballs
            </span>
          </>
        )}
      </div>
    </div>
  );
}
