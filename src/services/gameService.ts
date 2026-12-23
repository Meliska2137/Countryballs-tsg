import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { TradingCard } from '../data/cards';
import {
  BOOSTER_PRICE,
  CANDY_EXCHANGE_COIN_COST,
  CANDY_EXCHANGE_REWARD,
  CANDY_GAME_COOLDOWN_SEC,
  DAILY_REWARD_CANDY_CANES,
  DAILY_REWARD_COINS,
  MAX_CANDY_GAME_REWARD,
  MAX_LISTING_PRICE,
  MAX_SHOP_SELL_GAIN,
  MIN_LISTING_PRICE,
  STARTING_CANDY_CANES,
  STARTING_COINS,
  XMAS_BOOSTER_PRICE,
  getCardMarketPrice,
  getTodayUtcString,
  sanitizeDisplayName,
} from '../data/economy';

export interface UserProfileDoc {
  ownerId: string;
  displayName: string;
  coins: number;
  candyCanes: number;
  lastCandyGameAt?: Timestamp;
  packsOpened: number;
  lastDailyClaimDay: string;
  lastAction: string;
  lastRefId: string;
  counts: Record<string, number>;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MarketListingDoc {
  id: string;
  sellerId: string;
  sellerName: string;
  cardId: string;
  price: number;
  status: 'active' | 'sold' | 'cancelled';
  buyerId: string;
  buyerName: string;
  payoutClaimed: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function normalizeCounts(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (ID_REGEX.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
      result[k] = Math.floor(v);
    }
  }
  return result;
}

function addCardToCounts(counts: Record<string, number>, cardId: string): Record<string, number> {
  return {
    ...counts,
    [cardId]: (counts[cardId] ?? 0) + 1,
  };
}

function addCardsToCounts(
  counts: Record<string, number>,
  cardIds: string[]
): Record<string, number> {
  const next = { ...counts };
  for (const cardId of cardIds) {
    if (ID_REGEX.test(cardId)) {
      next[cardId] = (next[cardId] ?? 0) + 1;
    }
  }
  return next;
}

function removeCardFromCounts(counts: Record<string, number>, cardId: string): Record<string, number> {
  const next = { ...counts };
  const current = next[cardId] ?? 0;
  if (current <= 1) {
    delete next[cardId];
  } else {
    next[cardId] = current - 1;
  }
  return next;
}

function isChristmasCardId(cardId: string): boolean {
  return cardId.startsWith('xmas-');
}

export async function ensureUserProfile(user: User): Promise<UserProfileDoc> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfileDoc>;
      let candyCanes = typeof data.candyCanes === 'number' ? data.candyCanes : 0;

      // One-time welcome grant of candy canes for accounts created before the holiday update
      if (typeof data.candyCanes !== 'number') {
        try {
          await updateDoc(ref, {
            candyCanes: STARTING_CANDY_CANES,
            lastAction: 'xmas_bonus',
            updatedAt: serverTimestamp(),
          });
          candyCanes = STARTING_CANDY_CANES;
        } catch {
          // Leave candyCanes as-is if concurrent update already granted it
        }
      }

      return {
        ownerId: user.uid,
        displayName: sanitizeDisplayName(data.displayName ?? user.displayName),
        coins: typeof data.coins === 'number' ? data.coins : STARTING_COINS,
        candyCanes,
        lastCandyGameAt: data.lastCandyGameAt,
        packsOpened: typeof data.packsOpened === 'number' ? data.packsOpened : 0,
        lastDailyClaimDay: typeof data.lastDailyClaimDay === 'string' ? data.lastDailyClaimDay : '',
        lastAction: typeof data.lastAction === 'string' ? data.lastAction : 'signup',
        lastRefId: typeof data.lastRefId === 'string' ? data.lastRefId : '',
        counts: normalizeCounts(data.counts),
      };
    }

    const displayName = sanitizeDisplayName(user.displayName);
    await setDoc(ref, {
      ownerId: user.uid,
      displayName,
      coins: STARTING_COINS,
      candyCanes: STARTING_CANDY_CANES,
      packsOpened: 0,
      lastDailyClaimDay: '',
      lastAction: 'signup',
      lastRefId: '',
      counts: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ownerId: user.uid,
      displayName,
      coins: STARTING_COINS,
      candyCanes: STARTING_CANDY_CANES,
      packsOpened: 0,
      lastDailyClaimDay: '',
      lastAction: 'signup',
      lastRefId: '',
      counts: {},
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfileDoc) => void
): Unsubscribe {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<UserProfileDoc>;
      onData({
        ownerId: uid,
        displayName: sanitizeDisplayName(data.displayName),
        coins: typeof data.coins === 'number' ? data.coins : 0,
        candyCanes: typeof data.candyCanes === 'number' ? data.candyCanes : 0,
        lastCandyGameAt: data.lastCandyGameAt,
        packsOpened: typeof data.packsOpened === 'number' ? data.packsOpened : 0,
        lastDailyClaimDay: typeof data.lastDailyClaimDay === 'string' ? data.lastDailyClaimDay : '',
        lastAction: typeof data.lastAction === 'string' ? data.lastAction : 'signup',
        lastRefId: typeof data.lastRefId === 'string' ? data.lastRefId : '',
        counts: normalizeCounts(data.counts),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeActiveListings(
  onData: (listings: MarketListingDoc[]) => void
): Unsubscribe {
  const path = 'marketListings';
  const q = query(collection(db, path), where('status', '==', 'active'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items: MarketListingDoc[] = snap.docs.map((d) => {
        const data = d.data() as Omit<MarketListingDoc, 'id'>;
        return {
          id: d.id,
          sellerId: data.sellerId,
          sellerName: data.sellerName,
          cardId: data.cardId,
          price: data.price,
          status: data.status,
          buyerId: data.buyerId ?? '',
          buyerName: data.buyerName ?? '',
          payoutClaimed: Boolean(data.payoutClaimed),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      items.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMyListings(
  uid: string,
  onData: (listings: MarketListingDoc[]) => void
): Unsubscribe {
  const path = 'marketListings';
  const q = query(collection(db, path), where('sellerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items: MarketListingDoc[] = snap.docs.map((d) => {
        const data = d.data() as Omit<MarketListingDoc, 'id'>;
        return {
          id: d.id,
          sellerId: data.sellerId,
          sellerName: data.sellerName,
          cardId: data.cardId,
          price: data.price,
          status: data.status,
          buyerId: data.buyerId ?? '',
          buyerName: data.buyerName ?? '',
          payoutClaimed: Boolean(data.payoutClaimed),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      });
      items.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function claimDailyRewardTx(uid: string): Promise<{ claimed: boolean; day: string }> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const today = getTodayUtcString();
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      if (data.lastDailyClaimDay === today) {
        return { claimed: false, day: today };
      }
      const nextCoins = (typeof data.coins === 'number' ? data.coins : 0) + DAILY_REWARD_COINS;
      const nextCandyCanes =
        (typeof data.candyCanes === 'number' ? data.candyCanes : 0) + DAILY_REWARD_CANDY_CANES;
      tx.update(ref, {
        coins: nextCoins,
        candyCanes: nextCandyCanes,
        lastDailyClaimDay: today,
        lastAction: 'daily',
        updatedAt: serverTimestamp(),
      });
      return { claimed: true, day: today };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function openBoosterAtomicTx(uid: string, cardIds: string[]): Promise<boolean> {
  if (cardIds.length === 0) return false;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      const coins = typeof data.coins === 'number' ? data.coins : 0;
      if (coins < BOOSTER_PRICE) return false;
      const packs = typeof data.packsOpened === 'number' ? data.packsOpened : 0;
      const counts = normalizeCounts(data.counts);
      tx.update(ref, {
        coins: coins - BOOSTER_PRICE,
        packsOpened: packs + 1,
        counts: addCardsToCounts(counts, cardIds),
        lastAction: 'booster',
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function openChristmasBoosterAtomicTx(uid: string, cardIds: string[]): Promise<boolean> {
  if (cardIds.length === 0) return false;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      const candyCanes = typeof data.candyCanes === 'number' ? data.candyCanes : 0;
      if (candyCanes < XMAS_BOOSTER_PRICE) return false;
      const packs = typeof data.packsOpened === 'number' ? data.packsOpened : 0;
      const counts = normalizeCounts(data.counts);
      tx.update(ref, {
        candyCanes: candyCanes - XMAS_BOOSTER_PRICE,
        packsOpened: packs + 1,
        counts: addCardsToCounts(counts, cardIds),
        lastAction: 'xmas_booster',
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function grantCandyGameRewardTx(
  uid: string,
  rawReward: number
): Promise<{ granted: boolean; reward: number; cooldownSec?: number }> {
  const reward = Math.max(0, Math.min(MAX_CANDY_GAME_REWARD, Math.floor(rawReward)));
  if (reward <= 0) return { granted: false, reward: 0 };
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      if (data.lastCandyGameAt) {
        const elapsedMs = Date.now() - data.lastCandyGameAt.toMillis();
        const cooldownMs = CANDY_GAME_COOLDOWN_SEC * 1000;
        if (elapsedMs < cooldownMs) {
          return {
            granted: false,
            reward: 0,
            cooldownSec: Math.ceil((cooldownMs - elapsedMs) / 1000),
          };
        }
      }
      const nextCandyCanes = (typeof data.candyCanes === 'number' ? data.candyCanes : 0) + reward;
      tx.update(ref, {
        candyCanes: nextCandyCanes,
        lastCandyGameAt: serverTimestamp(),
        lastAction: 'candy_game',
        updatedAt: serverTimestamp(),
      });
      return { granted: true, reward };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function exchangeCoinsForCandyCanesTx(uid: string): Promise<boolean> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      const coins = typeof data.coins === 'number' ? data.coins : 0;
      if (coins < CANDY_EXCHANGE_COIN_COST) return false;
      const candyCanes = typeof data.candyCanes === 'number' ? data.candyCanes : 0;
      tx.update(ref, {
        coins: coins - CANDY_EXCHANGE_COIN_COST,
        candyCanes: candyCanes + CANDY_EXCHANGE_REWARD,
        lastAction: 'candy_exchange',
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function shopBuyCardTx(uid: string, cardId: string, price: number): Promise<boolean> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      const coins = typeof data.coins === 'number' ? data.coins : 0;
      if (coins < price) return false;
      const counts = normalizeCounts(data.counts);
      tx.update(ref, {
        coins: coins - price,
        counts: addCardToCounts(counts, cardId),
        lastAction: 'shop_buy',
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function shopSellCardTx(uid: string, cardId: string, price: number): Promise<boolean> {
  if (isChristmasCardId(cardId)) return false;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      const counts = normalizeCounts(data.counts);
      if ((counts[cardId] ?? 0) <= 0) return false;
      const coins = typeof data.coins === 'number' ? data.coins : 0;
      tx.update(ref, {
        coins: coins + price,
        counts: removeCardFromCounts(counts, cardId),
        lastAction: 'shop_sell',
        updatedAt: serverTimestamp(),
      });
      return true;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function shopSellDuplicatesTx(
  uid: string,
  catalog: TradingCard[]
): Promise<{ soldCount: number; earned: number }> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Profil nie istnieje.');
      const data = snap.data() as Partial<UserProfileDoc>;
      const counts = normalizeCounts(data.counts);
      const nextCounts = { ...counts };
      let soldCount = 0;
      let earned = 0;

      for (const card of catalog) {
        if (card.nonSellable || isChristmasCardId(card.id)) continue;
        const owned = nextCounts[card.id] ?? 0;
        if (owned > 1) {
          const sellEach = getCardMarketPrice(card).sell;
          const room = Math.floor((MAX_SHOP_SELL_GAIN - earned) / sellEach);
          const toSell = Math.min(owned - 1, Math.max(0, room));
          if (toSell > 0) {
            soldCount += toSell;
            earned += toSell * sellEach;
            nextCounts[card.id] = owned - toSell;
          }
        }
      }

      if (soldCount === 0) return { soldCount: 0, earned: 0 };

      const coins = typeof data.coins === 'number' ? data.coins : 0;
      tx.update(ref, {
        coins: coins + earned,
        counts: nextCounts,
        lastAction: 'shop_sell',
        updatedAt: serverTimestamp(),
      });
      return { soldCount, earned };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createPlayerListingTx(
  uid: string,
  sellerName: string,
  cardId: string,
  rawPrice: number
): Promise<string> {
  if (isChristmasCardId(cardId)) {
    throw new Error('Kart z boostera świątecznego nie można sprzedawać ani wystawiać na rynek.');
  }
  const price = Math.floor(rawPrice);
  if (!Number.isFinite(price) || price < MIN_LISTING_PRICE || price > MAX_LISTING_PRICE) {
    throw new Error(`Cena musi mieścić się w przedziale ${MIN_LISTING_PRICE}–${MAX_LISTING_PRICE} monet.`);
  }
  const safeName = sanitizeDisplayName(sellerName);
  const userRef = doc(db, 'users', uid);
  const listingRef = doc(collection(db, 'marketListings'));

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Profil nie istnieje.');
      const userData = userSnap.data() as Partial<UserProfileDoc>;
      const counts = normalizeCounts(userData.counts);
      if ((counts[cardId] ?? 0) < 1) {
        throw new Error('Nie posiadasz tej karty.');
      }

      tx.update(userRef, {
        counts: removeCardFromCounts(counts, cardId),
        lastAction: 'market_list',
        lastRefId: listingRef.id,
        updatedAt: serverTimestamp(),
      });

      tx.set(listingRef, {
        sellerId: uid,
        sellerName: safeName,
        cardId,
        price,
        status: 'active',
        buyerId: '',
        buyerName: '',
        payoutClaimed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    return listingRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marketListings/${listingRef.id}`);
  }
}

export async function buyPlayerListingTx(
  uid: string,
  buyerName: string,
  listingId: string
): Promise<{ cardId: string; price: number }> {
  const safeName = sanitizeDisplayName(buyerName);
  const userRef = doc(db, 'users', uid);
  const listingRef = doc(db, 'marketListings', listingId);

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, listingSnap] = await Promise.all([tx.get(userRef), tx.get(listingRef)]);
      if (!userSnap.exists()) throw new Error('Profil nie istnieje.');
      if (!listingSnap.exists()) throw new Error('Oferta nie jest już dostępna.');

      const userData = userSnap.data() as Partial<UserProfileDoc>;
      const listing = listingSnap.data() as Omit<MarketListingDoc, 'id'>;

      if (listing.status !== 'active') throw new Error('Ta karta została już sprzedana lub wycofana.');
      if (listing.sellerId === uid) throw new Error('Nie możesz kupić własnej oferty.');

      const coins = typeof userData.coins === 'number' ? userData.coins : 0;
      if (coins < listing.price) throw new Error('Masz za mało monet.');

      const counts = normalizeCounts(userData.counts);

      tx.update(listingRef, {
        status: 'sold',
        buyerId: uid,
        buyerName: safeName,
        payoutClaimed: false,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        coins: coins - listing.price,
        counts: addCardToCounts(counts, listing.cardId),
        lastAction: 'market_buy',
        lastRefId: listingId,
        updatedAt: serverTimestamp(),
      });

      return { cardId: listing.cardId, price: listing.price };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marketListings/${listingId}`);
  }
}

export async function cancelPlayerListingTx(uid: string, listingId: string): Promise<string> {
  const userRef = doc(db, 'users', uid);
  const listingRef = doc(db, 'marketListings', listingId);

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, listingSnap] = await Promise.all([tx.get(userRef), tx.get(listingRef)]);
      if (!userSnap.exists() || !listingSnap.exists()) throw new Error('Oferta nie istnieje.');

      const userData = userSnap.data() as Partial<UserProfileDoc>;
      const listing = listingSnap.data() as Omit<MarketListingDoc, 'id'>;

      if (listing.sellerId !== uid) throw new Error('To nie jest Twoja oferta.');
      if (listing.status !== 'active') throw new Error('Nie można anulować tej oferty.');

      const counts = normalizeCounts(userData.counts);

      tx.update(listingRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        counts: addCardToCounts(counts, listing.cardId),
        lastAction: 'market_cancel',
        lastRefId: listingId,
        updatedAt: serverTimestamp(),
      });

      return listing.cardId;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marketListings/${listingId}`);
  }
}

export async function claimListingPayoutTx(uid: string, listingId: string): Promise<number> {
  const userRef = doc(db, 'users', uid);
  const listingRef = doc(db, 'marketListings', listingId);

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, listingSnap] = await Promise.all([tx.get(userRef), tx.get(listingRef)]);
      if (!userSnap.exists() || !listingSnap.exists()) throw new Error('Oferta nie istnieje.');

      const userData = userSnap.data() as Partial<UserProfileDoc>;
      const listing = listingSnap.data() as Omit<MarketListingDoc, 'id'>;

      if (listing.sellerId !== uid) throw new Error('To nie jest Twoja oferta.');
      if (listing.status !== 'sold' || listing.payoutClaimed) {
        throw new Error('Wypłata została już odebrana.');
      }

      const coins = typeof userData.coins === 'number' ? userData.coins : 0;

      tx.update(listingRef, {
        payoutClaimed: true,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        coins: coins + listing.price,
        lastAction: 'market_claim',
        lastRefId: listingId,
        updatedAt: serverTimestamp(),
      });

      return listing.price;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marketListings/${listingId}`);
  }
}
