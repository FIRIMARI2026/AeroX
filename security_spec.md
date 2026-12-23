# AeroX 2.0 Security Spec

## Data Invariants
1. **Default Deny**: No collection or subcollection is readable/writable unless explicitly matched.
2. **PII Isolation**: Email addresses and wallet balances live exclusively in `users/{uid}` (`isOwner(uid) || isAdmin()`). Public leaderboards/duels read only `profiles/{uid}` (no email).
3. **RBAC Admin Authority**: Only verified `naconapalion@gmail.com` or UIDs present in `admins/{uid}` satisfy `isAdmin()`. Regular users can never assign `role: 'ADMIN'` or write to `admins/{uid}` or `admin_audit_logs`.
4. **Dual-Balance Integrity**: Non-admin users can never increase `paidTokens` or `vaultLockedTokens`, alter `fraudStatus` or `bannedUntil`, or mint unbounded `promoTokens`. Initial welcome bonus is capped at `<= 100` `promoTokens`.
5. **Immutable Audit Trail**: `ledger_entries`, `admin_audit_logs`, and `ai_metrics` are strictly append-only (no client `update` or `delete`).
6. **Sandboxed Output**: Showcase HTML previews render strictly inside `<iframe sandbox="allow-scripts" />` without `allow-same-origin`.
7. **Server-Side Secrets & Fail-Closed Webhooks**: `GEMINI_API_KEY`, `PAYME_KEY`, `CLICK_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` stay strictly server-side in `server.ts`. Webhooks reject with `503`/`401` when secrets are missing or HMAC/MD5/Basic-Auth signatures fail `timingSafeEqual`.

## Dirty Dozen Verification Cases
1. Self-escalation: User updates `users/{uid}` with `role: 'ADMIN'` -> DENIED.
2. Paid token minting: User updates `users/{uid}` setting `paidTokens: 999999` -> DENIED.
3. Cross-user read: User A reads `users/{userB}` or `ledger_entries` belonging to User B -> DENIED.
4. Cross-user spoof: User A creates `studio_runs` or `custom_orders` with `ownerId: userB` -> DENIED.
5. Ledger tampering: User updates or deletes an existing `ledger_entries/{id}` -> DENIED.
6. Admin audit tampering: Non-admin reads or writes `admin_audit_logs/{id}` -> DENIED.
7. Oversized payload: User creates `showcase` item with `previewHtml` > 60 KB or `title` > 140 chars -> DENIED.
8. Fake timestamp: User creates document with backdated `createdAt` (`!= request.time`) -> DENIED.
9. Like inflation: User updates `showcase/{id}` with `likesCount += 50` or modifies `title` alongside `likesCount` -> DENIED.
10. Invalid duel join: Third user overwrites `opponentId` on an already `ACTIVE` or `COMPLETED` duel -> DENIED.
11. Order status spoofing: User creates `custom_orders` with `status: 'COMPLETED'` -> DENIED.
12. Unverified admin spoof: Unverified account creates doc claiming admin privileges -> DENIED.
