# Countryballs TCG — Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & Isolation**: Each `/users/{userId}` document is strictly readable and writable only by the authenticated, email-verified user whose `request.auth.uid == userId`. No email addresses or PII are stored in Firestore.
2. **Initial Balance Integrity**: Creating a `/users/{userId}` profile must start with `coins == 300`, `packsOpened == 0`, `lastDailyClaimDay == ''`, `lastAction == 'signup'`, `lastRefId == ''`, and `counts.size() == 0`.
3. **Daily 200 Coin Reward**: Claiming the daily reward must change `coins` by exactly `+200`, set `lastDailyClaimDay` to the exact UTC date string of `request.time`, and fail if `lastDailyClaimDay` already equals today.
4. **Atomic Booster Opening**: Opening a booster requires `coins >= 100`, deducts exactly `100` coins, increments `packsOpened` by exactly `1`, and uses `lastAction == 'booster'`.
5. **Escrow-Safe Player Marketplace**:
   - A player can list a card (`marketListings/{listingId}`) only if they own at least 1 copy in `/users/{uid}.counts`, and their inventory must atomically decrement by 1 in the same transaction (`getAfter`).
   - A buyer cannot buy their own listing, cannot buy a non-`active` listing, and must atomically deduct `listing.price` from their own coins and add `+1` copy of `listing.cardId` in the same transaction (`getAfter`).
   - A seller can cancel only their own `active` listing and must atomically return `+1` copy of `listing.cardId` to their inventory (`getAfter`).
   - A seller can claim payout only once for their own `sold` listing where `payoutClaimed == false`, atomically adding `listing.price` to their coins and flipping `payoutClaimed` to `true` (`getAfter`).
6. **Terminal State Locking**: Once a listing is `cancelled`, or `sold` with `payoutClaimed == true`, no further updates are permitted.
7. **Immutable Fields**: `ownerId`, `createdAt` on `/users`; `sellerId`, `sellerName`, `cardId`, `price`, `createdAt` on `/marketListings`.
8. **Secure List Queries**: `/users` forbids `list`. `/marketListings` `allow list` explicitly evaluates `resource.data.status == 'active' || resource.data.sellerId == request.auth.uid || resource.data.buyerId == request.auth.uid`.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Signup Coin Inflation**: Creating `/users/alice` with `coins: 99999` → DENIED (`coins == 300`).
2. **Ghost Field Shadow Update**: Updating `/users/alice` with extra field `isAdmin: true` → DENIED (`hasOnly`).
3. **Double Daily Claim**: Claiming daily reward twice on same UTC date → DENIED (`lastDailyClaimDay != existing().lastDailyClaimDay`).
4. **Spoofed Future Daily Date**: Claiming daily reward with `lastDailyClaimDay: "2099-01-01"` → DENIED (`== utcDateString(request.time)`).
5. **Unverified Email Write**: Writing to `/users` or `/marketListings` with `email_verified: false` → DENIED (`isVerifiedUser()`).
6. **Cross-User Wallet Read/Write**: User Bob attempting `get`/`update` on `/users/alice` → DENIED (`isOwner(userId)`).
7. **Self-Purchase on Market**: Seller Alice attempting to buy her own active listing → DENIED (`existing().sellerId != request.auth.uid`).
8. **Price Tampering on Buy**: Buyer Bob updating `price: 1` while buying a `250` coin listing → DENIED (`affectedKeys().hasOnly(...)` + immutable `price`).
9. **Double Payout Claim**: Seller Alice claiming payout twice on a sold listing where `payoutClaimed == true` → DENIED (terminal state lock).
10. **Ghost Listing Without Inventory**: Creating a listing for `usa-fa-015` without decrementing `/users/alice.counts['usa-fa-015']` atomically → DENIED (`getAfter`).
11. **Unbounded ID Poisoning**: Creating a document at `/marketListings/` with a 1500-char ID or invalid symbols → DENIED (`isValidId`).
12. **Blanket User List Scraping**: Querying `collection(db, 'users')` → DENIED (`allow list: if false`).
