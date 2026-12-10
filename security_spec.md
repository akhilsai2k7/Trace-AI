# TRACE AI — Security Specification & Threat Model (Phase 0)

## 1. Core Data Invariants
1. **Identity Integrity**: Every created `lost_items`, `found_items`, `investigations`, and `users` document MUST bind `ownerId`/`finderId`/`uid` strictly to `request.auth.uid`.
2. **No Self-Assigned Privileges**: A user creating their own `/users/{userId}` document can ONLY set `role: 'student'` and cannot modify `role` during updates. Admin elevation requires an existing admin or verified bootstrap admin (`akhilsai2k7@gmail.com` with `email_verified == true`).
3. **PII & Secret Clue Isolation**: Contact details (`email`, `phone`, `contactInfo`) and private verification identifiers (`distinctiveFeatures`) are isolated into `/users/{userId}/private/*`, `/lost_items/{itemId}/private/*`, and `/found_items/{itemId}/private/*` accessible strictly by the record owner or an authorized administrator.
4. **Terminal State Locking**: Once a `lost_items`, `found_items`, `matches`, `verifications`, or `recovery_records` document reaches a terminal status (`recovered`, `collected`, `rejected`), non-admin writes are blocked.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on Firestore writes MUST equal `request.time`.
6. **Verified Accounts Only**: All write operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Registration**: Creating `/users/u1` with `{ ..., role: "admin" }` -> MUST return `PERMISSION_DENIED`.
2. **Ghost Field Injection on Lost Item**: Creating `/lost_items/item1` with extra `{ isVerified: true, adminOverride: true }` -> MUST return `PERMISSION_DENIED`.
3. **Email Spoofing Admin Bypass**: Request with `request.auth.token.email == "akhilsai2k7@gmail.com"` and `email_verified: false` -> MUST return `PERMISSION_DENIED`.
4. **Cross-Owner PII Read**: Authenticated student B calling `get` on `/lost_items/itemA/private/details` -> MUST return `PERMISSION_DENIED`.
5. **Unbounded ID Poisoning**: Creating `/lost_items/` with a 500-character or special-char document ID (`../admin`) -> MUST return `PERMISSION_DENIED`.
6. **Blanket Collection Scraping**: Unauthenticated or restricted `list` query on `/notifications` without `recipientId == request.auth.uid` -> MUST return `PERMISSION_DENIED`.
7. **Verification Self-Approval**: Claimant updating `/verifications/v1` with `{ status: "approved" }` -> MUST return `PERMISSION_DENIED`.
8. **Attempt Limit Bypass**: Claimant updating `/verifications/v1` by resetting `attempts: 0` -> MUST return `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating `/lost_items/item1` with backdated `createdAt` != `request.time` -> MUST return `PERMISSION_DENIED`.
10. **Terminal State Mutation**: Student attempting to reopen a `recovered` item (`status: "open"`) -> MUST return `PERMISSION_DENIED`.
11. **Owner Reassignment**: Updating `/lost_items/item1` to change `ownerId` to another UID -> MUST return `PERMISSION_DENIED`.
12. **Array Exhaustion**: Submitting `questions` or `claimantAnswers` arrays exceeding max bound (`> 5`) or invalid element types -> MUST return `PERMISSION_DENIED`.
