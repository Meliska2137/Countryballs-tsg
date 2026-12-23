import { useState, useRef, type PointerEvent } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';
import type { ArtTheme, TradingCard } from '../data/cards';
import { EnergyIcon, CardBackEmblem } from './EnergyIcon';

interface PolandCardProps {
  card: TradingCard;
  flipped?: boolean;
  interactive?: boolean;
  size?: 'sm' | 'md' | 'lg';
  locked?: boolean;
  onClick?: () => void;
}

interface CardPalette {
  frameClass: string;
  outerShadow: string;
  bodyBg: string;
  bodySheen: string;
  stageText: string;
  nameText: string;
  hpText: string;
  artBorder: string;
  artBg: string;
  rayA: string;
  rayB: string;
  ribbonClass: string;
  dividerClass: string;
  attackNameText: string;
  damageText: string;
  descText: string;
  footerText: string;
  weaknessText: string;
  resistanceText: string;
  metaText: string;
}

const CARD_PALETTES: Record<ArtTheme, CardPalette> = {
  crimson: {
    frameClass: 'gold-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.78),0_0_40px_-10px_rgba(200,30,43,0.34)]',
    bodyBg: 'linear-gradient(165deg,#fffaf5 0%,#f8e3dc 46%,#e8c6bc 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(200,30,43,0.2), transparent 46%), radial-gradient(circle at 12% 92%, rgba(212,175,55,0.22), transparent 42%)',
    stageText: 'text-[#7a3a35]',
    nameText: 'text-[#201011]',
    hpText: 'text-[#a31422]',
    artBorder: 'border-[#c29732]/90',
    artBg:
      'radial-gradient(circle at 52% 46%, #fff5e4 0%, #f5d8c8 40%, #c82534 86%, #6a0f18 100%)',
    rayA: '#7c0f19',
    rayB: '#f3dc8a',
    ribbonClass:
      'bg-gradient-to-r from-[#8f1622] via-[#c92a38] to-[#8f1622] text-[#fff8ee]',
    dividerClass: 'border-[#5a1f24]/15',
    attackNameText: 'text-[#221113]',
    damageText: 'text-[#9e121f]',
    descText: 'text-[#44292b]',
    footerText: 'text-[#44282b]',
    weaknessText: 'text-[#a31422]',
    resistanceText: 'text-[#2b4560]',
    metaText: 'text-[#6c4441]',
  },
  frost: {
    frameClass: 'silver-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.78),0_0_40px_-10px_rgba(147,112,219,0.36)]',
    bodyBg: 'linear-gradient(165deg,#f8f5ff 0%,#e5ddf6 48%,#cec0e9 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 16%, rgba(124,77,178,0.22), transparent 48%), radial-gradient(circle at 14% 90%, rgba(168,28,96,0.14), transparent 44%)',
    stageText: 'text-[#55427a]',
    nameText: 'text-[#1c132d]',
    hpText: 'text-[#7c1d58]',
    artBorder: 'border-[#8b72b8]/90',
    artBg:
      'radial-gradient(circle at 50% 44%, #f4efff 0%, #cfc1ec 36%, #5f4287 76%, #231636 100%)',
    rayA: '#3b2459',
    rayB: '#f1ecff',
    ribbonClass:
      'bg-gradient-to-r from-[#4b2d7a] via-[#7650ad] to-[#4b2d7a] text-[#f9f6ff]',
    dividerClass: 'border-[#3d2960]/18',
    attackNameText: 'text-[#1e1430]',
    damageText: 'text-[#7c1d58]',
    descText: 'text-[#392952]',
    footerText: 'text-[#37284f]',
    weaknessText: 'text-[#8e1c52]',
    resistanceText: 'text-[#2e3f68]',
    metaText: 'text-[#5a467b]',
  },
  ash: {
    frameClass: 'steel-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.85),0_0_40px_-10px_rgba(148,163,184,0.24)]',
    bodyBg: 'linear-gradient(165deg,#2f3641 0%,#20252e 48%,#141820 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 18%, rgba(200,30,43,0.22), transparent 48%), radial-gradient(circle at 14% 88%, rgba(148,163,184,0.16), transparent 44%)',
    stageText: 'text-[#a2aebc]',
    nameText: 'text-[#f3f6fa]',
    hpText: 'text-[#ff6370]',
    artBorder: 'border-[#8894a3]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #f1f4f7 0%, #cbd3db 38%, #5f6975 76%, #20252d 100%)',
    rayA: '#2c343e',
    rayB: '#dce2e8',
    ribbonClass:
      'bg-gradient-to-r from-[#323a46] via-[#515d6d] to-[#323a46] text-[#eef2f6]',
    dividerClass: 'border-white/14',
    attackNameText: 'text-[#f3f6fa]',
    damageText: 'text-[#ff6370]',
    descText: 'text-[#c4cdd7]',
    footerText: 'text-[#c6cfd9]',
    weaknessText: 'text-[#ff6370]',
    resistanceText: 'text-[#93c5fd]',
    metaText: 'text-[#94a0ae]',
  },
  cobalt: {
    frameClass: 'cobalt-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.8),0_0_40px_-10px_rgba(59,108,184,0.38)]',
    bodyBg: 'linear-gradient(165deg,#f6f9ff 0%,#dde7f7 48%,#c0d1eb 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 16%, rgba(47,85,150,0.22), transparent 48%), radial-gradient(circle at 14% 90%, rgba(165,36,64,0.16), transparent 44%)',
    stageText: 'text-[#314c78]',
    nameText: 'text-[#13213a]',
    hpText: 'text-[#1f4482]',
    artBorder: 'border-[#4a6ea8]/90',
    artBg:
      'radial-gradient(circle at 52% 44%, #f4f7fc 0%, #c8d8f0 38%, #3c5f96 76%, #182b4d 100%)',
    rayA: '#1d3660',
    rayB: '#e6eefb',
    ribbonClass:
      'bg-gradient-to-r from-[#1d396b] via-[#345c9e] to-[#7c2238] text-[#f5f8ff]',
    dividerClass: 'border-[#1d355c]/18',
    attackNameText: 'text-[#14223d]',
    damageText: 'text-[#8c1d35]',
    descText: 'text-[#283a5c]',
    footerText: 'text-[#273959]',
    weaknessText: 'text-[#9c1d35]',
    resistanceText: 'text-[#1e4a8c]',
    metaText: 'text-[#445c85]',
  },
  sakura: {
    frameClass: 'sakura-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.82),0_0_44px_-10px_rgba(223,122,165,0.42)]',
    bodyBg: 'linear-gradient(165deg,#fff6fa 0%,#f8ddea 48%,#e9c2d6 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(223,122,165,0.28), transparent 46%), radial-gradient(circle at 12% 92%, rgba(31,92,89,0.22), transparent 44%)',
    stageText: 'text-[#215955]',
    nameText: 'text-[#2d1221]',
    hpText: 'text-[#9e1e52]',
    artBorder: 'border-[#25635f]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #fff5fa 0%, #f8c6de 40%, #7d2d5b 78%, #1d3c3b 100%)',
    rayA: '#5f2146',
    rayB: '#ffe0f0',
    ribbonClass:
      'bg-gradient-to-r from-[#194d4a] via-[#801e4a] to-[#194d4a] text-[#fff4f9]',
    dividerClass: 'border-[#591d3a]/18',
    attackNameText: 'text-[#2b1020]',
    damageText: 'text-[#9e1e52]',
    descText: 'text-[#4a2338]',
    footerText: 'text-[#462135]',
    weaknessText: 'text-[#a31d52]',
    resistanceText: 'text-[#1b5a56]',
    metaText: 'text-[#6c3553]',
  },
  emerald: {
    frameClass: 'emerald-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.82),0_0_44px_-10px_rgba(44,138,82,0.42)]',
    bodyBg: 'linear-gradient(165deg,#f6fbf7 0%,#dceddf 48%,#bdd9c2 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(38,128,74,0.24), transparent 46%), radial-gradient(circle at 12% 92%, rgba(184,147,66,0.22), transparent 44%)',
    stageText: 'text-[#1a5c37]',
    nameText: 'text-[#102619]',
    hpText: 'text-[#8f1c2b]',
    artBorder: 'border-[#b89342]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #fafcf7 0%, #d4ead7 38%, #267847 76%, #133b24 100%)',
    rayA: '#134d2c',
    rayB: '#f2dea0',
    ribbonClass:
      'bg-gradient-to-r from-[#115933] via-[#1f7848] to-[#8a1f2d] text-[#f7fcf8]',
    dividerClass: 'border-[#15452b]/18',
    attackNameText: 'text-[#10261a]',
    damageText: 'text-[#8f1c2b]',
    descText: 'text-[#244230]',
    footerText: 'text-[#223e2d]',
    weaknessText: 'text-[#9c1c2c]',
    resistanceText: 'text-[#166534]',
    metaText: 'text-[#3b634b]',
  },
  khaki: {
    frameClass: 'khaki-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.84),0_0_42px_-10px_rgba(135,139,86,0.42)]',
    bodyBg: 'linear-gradient(165deg,#f5f1e4 0%,#ded8c0 48%,#bfb89a 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 16%, rgba(82,89,55,0.24), transparent 46%), radial-gradient(circle at 12% 90%, rgba(130,32,41,0.16), transparent 44%)',
    stageText: 'text-[#484f2c]',
    nameText: 'text-[#1e2313]',
    hpText: 'text-[#822029]',
    artBorder: 'border-[#8a7c48]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #f4f1e4 0%, #cfc9ae 38%, #59603b 76%, #242919 100%)',
    rayA: '#303620',
    rayB: '#e6deb8',
    ribbonClass:
      'bg-gradient-to-r from-[#363d24] via-[#515935] to-[#1d3152] text-[#f5f2e6]',
    dividerClass: 'border-[#33381f]/18',
    attackNameText: 'text-[#1f2414]',
    damageText: 'text-[#822029]',
    descText: 'text-[#363b26]',
    footerText: 'text-[#333824]',
    weaknessText: 'text-[#8c1d28]',
    resistanceText: 'text-[#1e3a5f]',
    metaText: 'text-[#4f5439]',
  },
  amber: {
    frameClass: 'amber-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.84),0_0_46px_-10px_rgba(224,123,45,0.44)]',
    bodyBg: 'linear-gradient(165deg,#fff8ee 0%,#f7dfc0 48%,#e9be8d 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(224,123,45,0.26), transparent 46%), radial-gradient(circle at 12% 92%, rgba(27,42,74,0.22), transparent 44%)',
    stageText: 'text-[#1f335c]',
    nameText: 'text-[#1c1d2e]',
    hpText: 'text-[#a61c1c]',
    artBorder: 'border-[#c97628]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #fff5d6 0%, #f5b95b 38%, #c93a2b 76%, #1b2847 100%)',
    rayA: '#8f241d',
    rayB: '#ffe299',
    ribbonClass:
      'bg-gradient-to-r from-[#1b2a4a] via-[#b83227] to-[#c98a1c] text-[#fff8ee]',
    dividerClass: 'border-[#242c44]/18',
    attackNameText: 'text-[#1c1e30]',
    damageText: 'text-[#a61c1c]',
    descText: 'text-[#3c2b22]',
    footerText: 'text-[#382924]',
    weaknessText: 'text-[#a61c1c]',
    resistanceText: 'text-[#1d3566]',
    metaText: 'text-[#5a3b2e]',
  },
  saffron: {
    frameClass: 'saffron-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.84),0_0_46px_-10px_rgba(224,168,27,0.46)]',
    bodyBg: 'linear-gradient(165deg,#fffbeb 0%,#fce89a 48%,#e6b953 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(158,42,31,0.22), transparent 46%), radial-gradient(circle at 12% 90%, rgba(184,122,20,0.26), transparent 44%)',
    stageText: 'text-[#782918]',
    nameText: 'text-[#2b160c]',
    hpText: 'text-[#9b111e]',
    artBorder: 'border-[#8f281c]/90',
    artBg:
      'radial-gradient(circle at 50% 44%, #fffbe0 0%, #f7d65c 38%, #c96f16 74%, #6e1f18 100%)',
    rayA: '#822319',
    rayB: '#fff0a6',
    ribbonClass:
      'bg-gradient-to-r from-[#6e1f18] via-[#9e2a1f] to-[#b87a14] text-[#fff8e1]',
    dividerClass: 'border-[#612b14]/20',
    attackNameText: 'text-[#2b160c]',
    damageText: 'text-[#9b111e]',
    descText: 'text-[#4a2b17]',
    footerText: 'text-[#452815]',
    weaknessText: 'text-[#9b111e]',
    resistanceText: 'text-[#5c3d22]',
    metaText: 'text-[#663d1f]',
  },
  turquoise: {
    frameClass: 'turquoise-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.84),0_0_46px_-10px_rgba(24,155,166,0.46)]',
    bodyBg: 'linear-gradient(165deg,#f0fdfa 0%,#c8f2ec 48%,#9be0d6 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(24,155,166,0.24), transparent 46%), radial-gradient(circle at 12% 90%, rgba(201,143,22,0.22), transparent 44%)',
    stageText: 'text-[#0e5c63]',
    nameText: 'text-[#0c2d30]',
    hpText: 'text-[#b32b2b]',
    artBorder: 'border-[#c48e1a]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #f4fffe 0%, #9ee7ea 38%, #157d8a 76%, #0b3a40 100%)',
    rayA: '#0e5c63',
    rayB: '#ffe899',
    ribbonClass:
      'bg-gradient-to-r from-[#0e5c63] via-[#16848c] to-[#c98f16] text-[#f0fdfa]',
    dividerClass: 'border-[#0e5c63]/18',
    attackNameText: 'text-[#0c2d30]',
    damageText: 'text-[#b32b2b]',
    descText: 'text-[#1c464a]',
    footerText: 'text-[#1a4044]',
    weaknessText: 'text-[#b32b2b]',
    resistanceText: 'text-[#1c4e80]',
    metaText: 'text-[#21595f]',
  },
  cinnabar: {
    frameClass: 'cinnabar-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.85),0_0_44px_-10px_rgba(181,51,36,0.44)]',
    bodyBg: 'linear-gradient(165deg,#f8f4ed 0%,#e6ded2 48%,#cabfb0 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(181,51,36,0.2), transparent 46%), radial-gradient(circle at 12% 92%, rgba(30,46,82,0.22), transparent 44%)',
    stageText: 'text-[#3a3442]',
    nameText: 'text-[#1f1a18]',
    hpText: 'text-[#b02418]',
    artBorder: 'border-[#52463d]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #faf6f0 0%, #dfd6c7 38%, #6b5d52 74%, #262e42 100%)',
    rayA: '#3b332e',
    rayB: '#f5ede0',
    ribbonClass:
      'bg-gradient-to-r from-[#243252] via-[#8f251e] to-[#3a312c] text-[#faf5ed]',
    dividerClass: 'border-[#332b26]/20',
    attackNameText: 'text-[#1f1a18]',
    damageText: 'text-[#b02418]',
    descText: 'text-[#3b322e]',
    footerText: 'text-[#38302c]',
    weaknessText: 'text-[#b02418]',
    resistanceText: 'text-[#223c73]',
    metaText: 'text-[#52463e]',
  },
  bamboo: {
    frameClass: 'bamboo-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.84),0_0_46px_-10px_rgba(124,58,237,0.42)]',
    bodyBg: 'linear-gradient(165deg,#fcfbf2 0%,#efeac4 48%,#d9cfa0 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(124,58,237,0.2), transparent 46%), radial-gradient(circle at 12% 92%, rgba(168,113,44,0.24), transparent 44%)',
    stageText: 'text-[#5b21b6]',
    nameText: 'text-[#2b1a2e]',
    hpText: 'text-[#be123c]',
    artBorder: 'border-[#854d0e]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #fffbe6 0%, #f2de88 36%, #9b6b2b 72%, #3b1c63 100%)',
    rayA: '#542a87',
    rayB: '#fef3c7',
    ribbonClass:
      'bg-gradient-to-r from-[#4c1d95] via-[#7c3aed] to-[#854d0e] text-[#fdfbf2]',
    dividerClass: 'border-[#4b2e52]/18',
    attackNameText: 'text-[#2b1a2e]',
    damageText: 'text-[#be123c]',
    descText: 'text-[#442c47]',
    footerText: 'text-[#3e2940]',
    weaknessText: 'text-[#be123c]',
    resistanceText: 'text-[#4c1d95]',
    metaText: 'text-[#5c3d61]',
  },
  tulip: {
    frameClass: 'tulip-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.84),0_0_46px_-10px_rgba(184,92,45,0.44)]',
    bodyBg: 'linear-gradient(165deg,#fbf9fa 0%,#ece3e6 48%,#d2c2ca 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(184,92,45,0.2), transparent 46%), radial-gradient(circle at 12% 92%, rgba(29,46,89,0.22), transparent 44%)',
    stageText: 'text-[#1e3366]',
    nameText: 'text-[#1c1a24]',
    hpText: 'text-[#9e2645]',
    artBorder: 'border-[#8f4c28]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #fdfaf7 0%, #e8cdb8 38%, #9e552c 74%, #1e2d54 100%)',
    rayA: '#1f2e52',
    rayB: '#f5e6d8',
    ribbonClass:
      'bg-gradient-to-r from-[#1e2f5c] via-[#a34c26] to-[#9b2f48] text-[#fdfaf7]',
    dividerClass: 'border-[#332430]/18',
    attackNameText: 'text-[#1c1a24]',
    damageText: 'text-[#9e2645]',
    descText: 'text-[#3c2d35]',
    footerText: 'text-[#382931]',
    weaknessText: 'text-[#9e2645]',
    resistanceText: 'text-[#1e3366]',
    metaText: 'text-[#5a3b45]',
  },
  maple: {
    frameClass: 'maple-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.88),0_0_46px_-10px_rgba(217,98,38,0.44)]',
    bodyBg: 'linear-gradient(165deg,#2a2320 0%,#1d241e 50%,#141212 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(245,158,11,0.22), transparent 46%), radial-gradient(circle at 12% 90%, rgba(40,79,50,0.32), transparent 46%)',
    stageText: 'text-[#9bd4a8]',
    nameText: 'text-[#fff7ed]',
    hpText: 'text-[#ff7847]',
    artBorder: 'border-[#c96a2b]/90',
    artBg:
      'radial-gradient(circle at 52% 46%, #ffedd5 0%, #ea580c 36%, #7f1d1d 70%, #142419 100%)',
    rayA: '#233b29',
    rayB: '#fcd34d',
    ribbonClass:
      'bg-gradient-to-r from-[#1e3a26] via-[#9c2b14] to-[#1e3a26] text-[#fff3e0]',
    dividerClass: 'border-white/14',
    attackNameText: 'text-[#fff7ed]',
    damageText: 'text-[#ff9248]',
    descText: 'text-[#d6cfc7]',
    footerText: 'text-[#d6cfc7]',
    weaknessText: 'text-[#ff7847]',
    resistanceText: 'text-[#86efac]',
    metaText: 'text-[#a8a29e]',
  },
  bohemia: {
    frameClass: 'bohemia-card-frame',
    outerShadow:
      'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.82),0_0_46px_-10px_rgba(59,140,82,0.42)]',
    bodyBg: 'linear-gradient(165deg,#f8fcf2 0%,#e3f0d8 48%,#c4deb3 100%)',
    bodySheen:
      'radial-gradient(circle at 86% 14%, rgba(201,31,47,0.16), transparent 46%), radial-gradient(circle at 14% 92%, rgba(28,68,156,0.2), transparent 46%)',
    stageText: 'text-[#1c449c]',
    nameText: 'text-[#162a1d]',
    hpText: 'text-[#b81828]',
    artBorder: 'border-[#2e7d47]/90',
    artBg:
      'radial-gradient(circle at 50% 42%, #ffffff 0%, #eaf5d6 40%, #3b8c52 78%, #163375 100%)',
    rayA: '#1c449c',
    rayB: '#f2f9d9',
    ribbonClass:
      'bg-gradient-to-r from-[#1c449c] via-[#b81828] to-[#2e7d47] text-[#ffffff]',
    dividerClass: 'border-[#1d3b27]/18',
    attackNameText: 'text-[#162a1d]',
    damageText: 'text-[#b81828]',
    descText: 'text-[#284231]',
    footerText: 'text-[#243d2d]',
    weaknessText: 'text-[#b81828]',
    resistanceText: 'text-[#1c449c]',
    metaText: 'text-[#3d6149]',
  },
};

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-[220px] h-[308px]',
  md: 'w-[292px] h-[409px]',
  lg: 'w-[320px] h-[448px] sm:w-[348px] sm:h-[487px]',
};

export function PolandCard({
  card,
  flipped = false,
  interactive = true,
  size = 'lg',
  locked = false,
  onClick,
}: PolandCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [imgError, setImgError] = useState(false);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, px: 50, py: 50, active: false });

  const palette = CARD_PALETTES[card.artTheme];
  const isFullArt = Boolean(card.isFullArt);
  const isMythic = Boolean(card.isMythic);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!interactive || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const y = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);

    const rotateY = (x - 0.5) * 22;
    const rotateX = (0.5 - y) * 20;

    setTilt({
      rotateX,
      rotateY,
      px: x * 100,
      py: y * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    if (!interactive) return;
    setTilt({ rotateX: 0, rotateY: 0, px: 50, py: 50, active: false });
  };

  const isCompact = size === 'sm';
  const holoOpacity = locked
    ? 0
    : isMythic
      ? tilt.active
        ? 0.82
        : 0.42
      : isFullArt
        ? tilt.active
          ? 0.72
          : 0.34
        : tilt.active
          ? 0.62
          : 0.24;
  const sparkleOpacity = locked
    ? 0
    : isMythic
      ? tilt.active
        ? 0.84
        : 0.4
      : isFullArt
        ? tilt.active
          ? 0.7
          : 0.32
        : tilt.active
          ? 0.55
          : 0.2;
  const artShiftX = tilt.active ? (tilt.px - 50) * (isFullArt ? -0.18 : -0.14) : 0;
  const artShiftY = tilt.active ? (tilt.py - 50) * (isFullArt ? -0.16 : -0.12) : 0;

  return (
    <div
      ref={containerRef}
      className={`perspective-1200 relative select-none ${SIZE_CLASSES[size]} ${
        onClick ? 'cursor-pointer' : ''
      }`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={
        flipped
          ? 'Rewers karty Countryballs — kliknij, aby odwrócić'
          : locked
            ? 'Zablokowana karta — otwórz booster, aby odkryć'
            : `Karta ${card.name} (${card.number}/${card.setTotal}), ${card.hp} HP, ${card.rarity}`
      }
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      {/* Outer 3D tilt wrapper */}
      <div
        className="preserve-3d h-full w-full"
        style={{
          transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) scale(${
            tilt.active ? 1.03 : 1
          })`,
          transition: tilt.active
            ? 'transform 90ms ease-out'
            : 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Inner 3D flip wrapper */}
        <div
          className={`preserve-3d relative h-full w-full rounded-[18px] ${
            locked
              ? 'shadow-[0_26px_60px_-14px_rgba(0,0,0,0.78)]'
              : isMythic
                ? 'shadow-[0_30px_76px_-10px_rgba(0,0,0,0.9),0_0_58px_-6px_rgba(192,132,252,0.58),0_0_32px_-8px_rgba(255,224,138,0.5)]'
                : isFullArt
                  ? 'shadow-[0_28px_68px_-12px_rgba(0,0,0,0.86),0_0_48px_-8px_rgba(243,220,138,0.42)]'
                  : palette.outerShadow
          }`}
          style={{
            transform: `rotateY(${flipped ? 180 : 0}deg)`,
            transition: 'transform 640ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* FRONT FACE */}
          {isFullArt && !locked ? (
            /* ===== FULL ART / MYTHIC BORDERLESS RARE CARD ===== */
            <div
              className={`backface-hidden absolute inset-0 overflow-hidden rounded-[18px] p-[7px] ${
                isMythic ? 'mythic-card-frame' : 'fullart-card-frame'
              }`}
            >
              <div className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[12px] bg-[#12141a]">
                {/* Full-bleed edge-to-edge artwork with parallax zoom */}
                {imgError ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#1c202a] text-[#f3dc8a]">
                    <ShieldAlert className="h-9 w-9" />
                    <span className="font-display text-lg font-bold">{card.name}</span>
                  </div>
                ) : (
                  <img
                    src={card.imageUrl}
                    alt={`${card.name} — ilustracja Full Art`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-150"
                    style={{
                      objectPosition: card.imageObjectPosition ?? '50% 50%',
                      transform: `translate3d(${artShiftX}px, ${artShiftY}px, 0) scale(1.06)`,
                    }}
                  />
                )}

                {/* Prismatic holographic rainbow + etched foil + sparkle layers */}
                <div
                  className="holo-foil pointer-events-none absolute inset-0 z-10"
                  style={{
                    backgroundPosition: `${tilt.px}% ${tilt.py}%`,
                    opacity: holoOpacity,
                    transition: tilt.active ? 'opacity 100ms ease-out' : 'opacity 320ms ease-out',
                  }}
                />
                <div
                  className={`${isMythic ? 'mythic-etch' : 'fullart-etch'} pointer-events-none absolute inset-0 z-10`}
                  style={{ opacity: tilt.active ? (isMythic ? 0.68 : 0.58) : isMythic ? 0.34 : 0.24 }}
                />
                <div
                  className="holo-sparkle pointer-events-none absolute inset-0 z-10"
                  style={{
                    backgroundPosition: `${tilt.px * 0.45}% ${tilt.py * 0.45}%, ${tilt.px * 0.25}% ${tilt.py * 0.25}%`,
                    opacity: sparkleOpacity,
                    transition: tilt.active ? 'opacity 100ms ease-out' : 'opacity 320ms ease-out',
                  }}
                />

                {/* Top gradient scrim + floating Header */}
                <div
                  className={`relative z-20 flex items-baseline justify-between gap-2 bg-gradient-to-b from-black/82 via-black/48 to-transparent ${
                    isCompact ? 'px-2.5 pt-2 pb-5' : 'px-3.5 pt-3 pb-7'
                  }`}
                >
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span
                      className={`font-semibold tracking-wider uppercase shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${
                        isMythic ? 'text-[#e9d5ff]' : 'text-[#f3dc8a]'
                      } ${isCompact ? 'text-[7px]' : 'text-[9.5px]'}`}
                    >
                      {card.stage}
                    </span>
                    <h3
                      className={`font-display truncate font-bold tracking-tight text-white leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
                        isCompact ? 'text-[12.5px]' : 'text-[19px] sm:text-[21px]'
                      }`}
                    >
                      {card.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="flex items-baseline gap-0.5 text-[#fff6e0] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                      <span
                        className={`font-bold uppercase ${isCompact ? 'text-[7.5px]' : 'text-[10px]'}`}
                      >
                        HP
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums leading-none ${
                          isCompact ? 'text-[15px]' : 'text-[21px]'
                        }`}
                      >
                        {card.hp}
                      </span>
                    </span>
                    <EnergyIcon type={card.type} size={isCompact ? 15 : 21} />
                  </div>
                </div>

                {/* Open unobstructed artwork center window */}
                <div className="relative z-10 flex-1" />

                {/* Bottom frosted scrim + floating attacks & edition metadata */}
                <div
                  className={`relative z-20 bg-gradient-to-t from-black/95 via-black/82 to-transparent ${
                    isCompact ? 'px-2.5 pt-7 pb-2' : 'px-3.5 pt-10 pb-2.5'
                  }`}
                >
                  <div className={isCompact ? 'space-y-1.5' : 'space-y-2.5'}>
                    {card.attacks.map((attack, index) => (
                      <div
                        key={attack.id}
                        className={index > 0 ? 'border-t border-white/18 pt-1.5' : ''}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            {attack.cost.map((costType, i) => (
                              <EnergyIcon
                                key={`${attack.id}-${i}`}
                                type={costType}
                                size={isCompact ? 11 : 16}
                              />
                            ))}
                            <span
                              className={`font-display ml-1 font-bold tracking-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${
                                isCompact ? 'text-[10.5px]' : 'text-[15.5px]'
                              }`}
                            >
                              {attack.name}
                            </span>
                          </div>
                          <span
                            className={`font-mono font-bold tabular-nums text-[#f3dc8a] shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${
                              isCompact ? 'text-[10.5px]' : 'text-[15.5px]'
                            }`}
                          >
                            {attack.damage}
                          </span>
                        </div>
                        {!isCompact && (
                          <p className="mt-0.5 text-[10px] leading-snug text-[#ece6dc]/92 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                            {attack.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Weakness / Resistance / Retreat */}
                  <div
                    className={`mt-2 flex items-center justify-between border-t border-white/18 text-[#e2dcd2] ${
                      isCompact ? 'pt-1 text-[7px]' : 'pt-1.5 text-[9px]'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span className="font-semibold">{card.weakness.label}</span>
                      <span className="font-mono font-bold tabular-nums text-[#ff7b85]">
                        {card.weakness.value}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-semibold">{card.resistance.label}</span>
                      <span className="font-mono font-bold tabular-nums text-[#93c5fd]">
                        {card.resistance.value}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-semibold">Odwrót</span>
                      <span className="inline-flex items-center gap-0.5">
                        {Array.from({ length: card.retreatCost }).map((_, i) => (
                          <RotateCcw
                            key={i}
                            className={isCompact ? 'h-2.5 w-2.5' : 'h-3 w-3'}
                            strokeWidth={2.4}
                          />
                        ))}
                      </span>
                    </div>
                  </div>

                  {/* Bottom Full Art rarity stamp */}
                  <div
                    className={`mt-1 flex items-center justify-between font-mono ${
                      isMythic ? 'text-[#e9d5ff]' : 'text-[#f3dc8a]/90'
                    } ${isCompact ? 'text-[6.5px]' : 'text-[8.5px]'}`}
                  >
                    <span className="truncate font-sans font-medium">{card.illustrator}</span>
                    <span className="tabular-nums font-bold">
                      {card.number}/{card.setTotal} · {card.rarity}
                    </span>
                  </div>
                </div>

                {/* Specular glare */}
                <div
                  className="pointer-events-none absolute inset-0 z-30"
                  style={{
                    background: `radial-gradient(circle at ${tilt.px}% ${tilt.py}%, rgba(255,255,255,${
                      tilt.active ? 0.36 : 0.1
                    }) 0%, rgba(255,255,255,0) 58%)`,
                    transition: tilt.active ? 'opacity 80ms linear' : 'opacity 360ms ease-out',
                  }}
                />
              </div>
            </div>
          ) : (
            /* ===== STANDARD FRAMED CARD (AND LOCKED SILHOUETTE) ===== */
            <div
              className={`backface-hidden absolute inset-0 overflow-hidden rounded-[18px] p-[9px] ${
                locked
                  ? isMythic
                    ? 'mythic-card-frame opacity-85'
                    : isFullArt
                      ? 'fullart-card-frame opacity-85'
                      : 'steel-card-frame'
                  : palette.frameClass
              }`}
            >
              {/* Metallic holographic overlay on card frame */}
              <div
                className="holo-foil pointer-events-none absolute inset-0 z-30 rounded-[18px]"
                style={{
                  backgroundPosition: `${tilt.px}% ${tilt.py}%`,
                  opacity: holoOpacity * 0.65,
                  transition: tilt.active ? 'opacity 120ms ease-out' : 'opacity 360ms ease-out',
                }}
              />

              {/* Card inner surface */}
              <div
                className={`relative flex h-full w-full flex-col overflow-hidden rounded-[11px] ${
                  isCompact ? 'p-2' : 'p-3'
                }`}
                style={{
                  background: locked
                    ? 'linear-gradient(165deg,#252a33 0%,#181b22 100%)'
                    : palette.bodyBg,
                }}
              >
                {/* Subtle theme sheen inside card */}
                {!locked && (
                  <div
                    className="pointer-events-none absolute inset-0 opacity-65"
                    style={{ backgroundImage: palette.bodySheen }}
                  />
                )}

                {/* Top Header Row: Stage + Name + HP + Type */}
                <div className="relative z-10 flex items-baseline justify-between gap-2 pb-1.5">
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span
                      className={`font-semibold tracking-wider uppercase shrink-0 ${
                        locked ? 'text-[#7c8794]' : palette.stageText
                      } ${isCompact ? 'text-[8px]' : 'text-[10px]'}`}
                    >
                      {locked ? (isMythic ? 'Mityczna' : isFullArt ? 'Full Art' : '???') : card.stage}
                    </span>
                    <h3
                      className={`font-display truncate font-bold tracking-tight leading-none ${
                        locked ? 'text-[#cbd5e1]' : palette.nameText
                      } ${isCompact ? 'text-[12px]' : 'text-[18px] sm:text-[19px]'}`}
                    >
                      {locked ? 'Nieodkryta' : card.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`flex items-baseline gap-0.5 ${
                        locked ? 'text-[#64748b]' : palette.hpText
                      }`}
                    >
                      <span
                        className={`font-bold uppercase ${isCompact ? 'text-[8px]' : 'text-[10px]'}`}
                      >
                        HP
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums leading-none ${
                          isCompact ? 'text-[15px]' : 'text-[21px]'
                        }`}
                      >
                        {locked ? '---' : card.hp}
                      </span>
                    </span>
                    <EnergyIcon type={card.type} size={isCompact ? 15 : 21} />
                  </div>
                </div>

                {/* Artwork Chamber */}
                <div
                  className={`relative z-10 w-full overflow-hidden rounded-[7px] border-2 shadow-[inset_0_2px_10px_rgba(0,0,0,0.28),0_2px_6px_rgba(0,0,0,0.16)] ${
                    locked ? 'border-[#475569]/80' : palette.artBorder
                  } ${isCompact ? 'h-[126px]' : 'h-[192px] sm:h-[214px]'}`}
                  style={{
                    background: locked
                      ? 'linear-gradient(135deg, #21252e 0%, #14171d 100%)'
                      : palette.artBg,
                  }}
                >
                  {/* Radial sunburst lines behind character */}
                  {!locked && (
                    <svg
                      className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                      viewBox="0 0 320 220"
                      preserveAspectRatio="xMidYMid slice"
                      aria-hidden="true"
                    >
                      <g transform="translate(160 118)">
                        {Array.from({ length: 16 }).map((_, idx) => (
                          <polygon
                            key={idx}
                            points="0,0 -14,-190 14,-190"
                            transform={`rotate(${idx * 22.5})`}
                            fill={idx % 2 === 0 ? palette.rayA : palette.rayB}
                            opacity={idx % 2 === 0 ? '0.42' : '0.32'}
                          />
                        ))}
                      </g>
                    </svg>
                  )}

                  {/* Character PNG with subtle parallax */}
                  {imgError ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-[#5a141a]">
                      <ShieldAlert className="h-8 w-8" />
                      <span className="text-xs font-semibold">{card.name}</span>
                    </div>
                  ) : (
                    <img
                      src={card.imageUrl}
                      alt={`${card.name} — ilustracja karty kolekcjonerskiej`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      draggable={false}
                      className={`pointer-events-none relative z-10 h-full w-full object-center transition-transform duration-150 ${
                        isFullArt ? 'object-cover' : 'object-contain'
                      } ${
                        isCompact ? 'scale-[1.06] p-1' : 'scale-[1.08] p-1.5'
                      } ${locked ? 'brightness-0 opacity-35 blur-[2px]' : 'drop-shadow-[0_12px_14px_rgba(24,8,10,0.42)]'}`}
                      style={
                        locked
                          ? undefined
                          : {
                              transform: `translate3d(${artShiftX}px, ${artShiftY}px, 0) scale(${
                                isCompact ? 1.06 : 1.08
                              })`,
                            }
                      }
                    />
                  )}

                  {/* Holographic foil rainbow & sparkle strictly inside art box */}
                  {!locked && (
                    <>
                      <div
                        className="holo-foil pointer-events-none absolute inset-0 z-20"
                        style={{
                          backgroundPosition: `${tilt.px}% ${tilt.py}%`,
                          opacity: holoOpacity,
                          transition: tilt.active ? 'opacity 100ms ease-out' : 'opacity 320ms ease-out',
                        }}
                      />
                      <div
                        className="holo-sparkle pointer-events-none absolute inset-0 z-20"
                        style={{
                          backgroundPosition: `${tilt.px * 0.4}% ${tilt.py * 0.4}%, ${tilt.px * 0.25}% ${tilt.py * 0.25}%`,
                          opacity: sparkleOpacity,
                          transition: tilt.active ? 'opacity 100ms ease-out' : 'opacity 320ms ease-out',
                        }}
                      />
                    </>
                  )}

                  {locked && (
                    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1">
                      <span className="font-mono text-lg font-bold tracking-widest text-[#cbd5e1]/85">
                        {card.number}/{card.setTotal}
                      </span>
                      {isMythic ? (
                        <span className="text-[10px] font-semibold tracking-wider text-[#e9d5ff]/95">
                          ✦ Mityczny Full Art
                        </span>
                      ) : (
                        isFullArt && (
                          <span className="text-[10px] font-semibold tracking-wider text-[#f3dc8a]/90">
                            ★ Full Art
                          </span>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Art sub-caption bar */}
                <div
                  className={`relative z-10 mt-1.5 flex items-center justify-center rounded-[3px] px-2 font-semibold ${
                    locked ? 'bg-[#333c4a] text-[#cbd5e1]' : palette.ribbonClass
                  } ${isCompact ? 'py-0.5 text-[7px]' : 'py-0.5 text-[9.5px]'}`}
                >
                  <span className="truncate">
                    {locked ? 'Otwórz booster, aby poznać kartę' : card.subtitle}
                  </span>
                </div>

                {/* Attacks Section */}
                <div
                  className={`relative z-10 flex flex-1 flex-col justify-center ${
                    isCompact ? 'gap-1.5 py-1.5' : 'gap-2.5 py-2.5'
                  }`}
                >
                  {locked ? (
                    <div className="space-y-2 px-1 opacity-35">
                      <div className="h-3 w-3/4 rounded bg-white/30" />
                      <div className="h-2 w-full rounded bg-white/20" />
                      <div className="h-3 w-2/3 rounded bg-white/30" />
                    </div>
                  ) : (
                    card.attacks.map((attack, index) => (
                      <div
                        key={attack.id}
                        className={index > 0 ? `border-t ${palette.dividerClass} pt-2` : ''}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            {attack.cost.map((costType, i) => (
                              <EnergyIcon
                                key={`${attack.id}-${i}`}
                                type={costType}
                                size={isCompact ? 12 : 17}
                              />
                            ))}
                            <span
                              className={`font-display ml-1 font-bold tracking-tight ${palette.attackNameText} ${
                                isCompact ? 'text-[11px]' : 'text-[16px]'
                              }`}
                            >
                              {attack.name}
                            </span>
                          </div>
                          <span
                            className={`font-mono font-bold tabular-nums shrink-0 ${palette.damageText} ${
                              isCompact ? 'text-[11px]' : 'text-[16px]'
                            }`}
                          >
                            {attack.damage}
                          </span>
                        </div>
                        {!isCompact && (
                          <p className={`mt-1 text-[10.5px] leading-snug ${palette.descText}`}>
                            {attack.description}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Weakness / Resistance / Retreat Footer Bar */}
                <div
                  className={`relative z-10 flex items-center justify-between border-t ${
                    locked
                      ? 'border-white/12 text-[#8a94a3]'
                      : `${palette.dividerClass} ${palette.footerText}`
                  } ${isCompact ? 'pt-1 text-[7.5px]' : 'pt-1.5 text-[9.5px]'}`}
                >
                  <div className="flex items-center gap-1">
                    <span className="font-semibold">{card.weakness.label}</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        locked ? 'text-[#64748b]' : palette.weaknessText
                      }`}
                    >
                      {locked ? '--' : card.weakness.value}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-semibold">{card.resistance.label}</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        locked ? 'text-[#64748b]' : palette.resistanceText
                      }`}
                    >
                      {locked ? '--' : card.resistance.value}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-semibold">Odwrót</span>
                    <span className="inline-flex items-center gap-0.5">
                      {locked
                        ? '--'
                        : Array.from({ length: card.retreatCost }).map((_, i) => (
                            <RotateCcw
                              key={i}
                              className={isCompact ? 'h-2.5 w-2.5' : 'h-3 w-3'}
                              strokeWidth={2.4}
                            />
                          ))}
                    </span>
                  </div>
                </div>

                {/* Bottom edition metadata line */}
                <div
                  className={`relative z-10 mt-1 flex items-center justify-between font-mono ${
                    locked ? 'text-[#6b7685]' : palette.metaText
                  } ${isCompact ? 'text-[6.5px]' : 'text-[8.5px]'}`}
                >
                  <span className="truncate font-sans font-medium">{card.illustrator}</span>
                  <span className="tabular-nums font-semibold">
                    {card.number}/{card.setTotal} · {locked ? '---' : card.rarity}
                  </span>
                </div>
              </div>

              {/* Dynamic specular glare following pointer */}
              {!locked && (
                <div
                  className="pointer-events-none absolute inset-0 z-40 rounded-[18px]"
                  style={{
                    background: `radial-gradient(circle at ${tilt.px}% ${tilt.py}%, rgba(255,255,255,${
                      tilt.active ? 0.34 : 0.08
                    }) 0%, rgba(255,255,255,0) 58%)`,
                    transition: tilt.active ? 'opacity 80ms linear' : 'opacity 360ms ease-out',
                  }}
                />
              )}
            </div>
          )}

          {/* BACK FACE */}
          <div
            className="backface-hidden absolute inset-0 overflow-hidden rounded-[18px]"
            style={{ transform: 'rotateY(180deg)' }}
          >
            <CardBackEmblem compact={isCompact} />
          </div>
        </div>
      </div>
    </div>
  );
}
