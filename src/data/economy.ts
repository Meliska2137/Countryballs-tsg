import type { TradingCard } from './cards';

export const BOOSTER_PRICE = 100;
export const XMAS_BOOSTER_PRICE = 50;
export const CARDS_PER_BOOSTER = 5;
export const STARTING_COINS = 300;
export const STARTING_CANDY_CANES = 50;
export const DAILY_REWARD_COINS = 200;
export const DAILY_REWARD_CANDY_CANES = 50;
export const RESCUE_COINS = 100;
export const MIN_LISTING_PRICE = 10;
export const MAX_LISTING_PRICE = 10000;
export const MAX_DISPLAY_NAME_LENGTH = 60;
export const MAX_SHOP_SELL_GAIN = 2500;
export const CANDY_EXCHANGE_COIN_COST = 100;
export const CANDY_EXCHANGE_REWARD = 25;
export const MAX_CANDY_GAME_REWARD = 30;
export const CANDY_GAME_COOLDOWN_SEC = 10;

export function getTodayUtcString(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : 'Kolekcjoner';
}

export interface CardMarketPrice {
  buy: number;
  sell: number;
}

/**
 * Deterministic collector market prices based on rarity and HP.
 * Selling duplicates funds new boosters while rare Full Art cards command higher value.
 */
export function getCardMarketPrice(card: TradingCard): CardMarketPrice {
  if (card.isMythic) {
    // 210–220 HP Mythic Full Art cards
    const bonus = Math.max(0, card.hp - 210) * 4;
    return {
      buy: 880 + bonus,
      sell: 440 + Math.round(bonus / 2),
    };
  }

  if (card.isFullArt) {
    // 180–200 HP Full Art cards
    const bonus = Math.max(0, card.hp - 180) * 2;
    return {
      buy: 360 + bonus * 2,
      sell: 180 + bonus,
    };
  }

  // Standard Holo cards (130–160 HP)
  const bonus = Math.max(0, card.hp - 130);
  return {
    buy: 140 + bonus * 2,
    sell: 60 + bonus,
  };
}

export function formatCoins(amount: number): string {
  return amount.toLocaleString('pl-PL');
}
