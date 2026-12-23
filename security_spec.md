# Security Specification — Jejak Juz 30 Payment & Device-Lock System

## Data Invariants
1. Only verified admin (`lihunsholehudin@gmail.com` with `email_verified == true`) can edit BSI bank details (`appSettings/payment`), list orders, approve/reject orders, create licenses, list licenses, or revoke licenses.
2. Every player payment order must start with `status: 'pending'`, `amount: 20000`, `licenseCode: ''`, valid `deviceId`, and server timestamp `request.time`.
3. A license code (`licenses/{code}`) starts as `status: 'unused'` and `boundDeviceId: ''`. Once redeemed by the first phone (`status: 'bound'`), no non-admin client can rebind, overwrite, or reuse it on a second `deviceId`.
4. Non-admin users cannot `list` either `orders` or `licenses`, preventing PII scraping and license-code enumeration.
5. Admin access passcode (`ADMIN_ACCESS_CODE`) is verified exclusively on the backend (`/api/admin/verify-code`) using `scrypt`/`timingSafeEqual`, never embedded in client code.

## Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated client attempts `list` on `/orders`.
2. Unauthenticated client attempts `list` on `/licenses`.
3. Buyer attempts to create an order with `status: 'approved'`.
4. Buyer attempts to create an order with `amount: 1` (price tampering).
5. Buyer attempts to create an order with an injected ghost field `{ isPaid: true }`.
6. Buyer attempts to update `/orders/{orderId}` to self-approve.
7. Second phone attempts to overwrite `boundDeviceId` on an already `bound` license.
8. Non-admin attempts to create a new license document in `/licenses/FAKE-CODE`.
9. Non-admin attempts to overwrite `appSettings/payment` bank account number.
10. Attacker with unverified email matching admin attempts admin write (`email_verified: false`).
11. Attacker submits a 2KB oversized string in `buyerName` or `deviceId`.
12. Attacker submits client-forged `createdAt` or `redeemedAt` timestamp != `request.time`.
