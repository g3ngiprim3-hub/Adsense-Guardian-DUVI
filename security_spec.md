# Security Specification — AdSense Guardian DUVI (Cloud Multi-Domain Sync)

## 1. Data Invariants
1. Every document under `/users/{userId}` is strictly owned by `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. A `ManagedDomain` or `SavedReport` cannot be created or modified unless the parent `/users/{userId}` profile document exists and belongs to the authenticated user (Master Gate).
3. PII (`email`) is strictly isolated to the owner; no cross-user `get` or `list` queries are allowed on `/users` or subcollections.
4. All IDs (`userId`, `domainId`, `reportId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
5. `ownerId`, `uid`, and `createdAt` are immutable after creation. All `createdAt` and `updatedAt` fields must equal server `request.time`.
6. No shadow fields or self-assigned privilege fields (`role`, `isAdmin`, `plan`) are permitted on any write.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read/write**: Read `/users/u1/domains/d1` with `auth: null` -> `PERMISSION_DENIED`.
2. **Unverified email spoof**: Write `/users/u1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-user domain read**: Authenticated `u2` reads `/users/u1/domains/d1` -> `PERMISSION_DENIED`.
4. **Cross-user profile list**: Authenticated `u2` lists `/users` -> `PERMISSION_DENIED`.
5. **Identity spoofing on create**: `u1` creates `/users/u1/domains/d1` with `ownerId: "u2"` -> `PERMISSION_DENIED`.
6. **Shadow field injection**: `u1` creates `/users/u1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Orphan subcollection write**: `u1` creates `/users/u1/domains/d1` before `/users/u1` exists -> `PERMISSION_DENIED`.
8. **ID poisoning**: `u1` creates domain with ID containing spaces or > 128 chars -> `PERMISSION_DENIED`.
9. **Immutable owner tampering**: `u1` updates domain changing `ownerId` -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: `u1` creates report with `createdAt` different from `request.time` -> `PERMISSION_DENIED`.
11. **Value poisoning (score out of bounds)**: `u1` updates domain with `lastPerformanceScore: 999` or string `"high"` -> `PERMISSION_DENIED`.
12. **Oversized payload DoW**: `u1` creates report with `summary` length > 12000 characters -> `PERMISSION_DENIED`.
