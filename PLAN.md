# Ecospare MVP — Build Plan

Marketplace for used PC parts in Tunisia (TND), with a structured catalog, condition evidence and escrow payments. This plan follows the spec; the **Decisions & open questions** section lists where I had to interpret it. Please confirm or correct those before I start.

## Stack (pinned)
- Next.js 15 (App Router, TS strict, Server Actions), Tailwind CSS, `next/image`, PWA manifest
- PostgreSQL + Prisma (latest stable). Money stored as `Decimal(12,3)`: TND has 3 decimals (millimes). All fee math in one `lib/money.ts` using integer millimes, so there are no float errors
- Auth.js v5 + Prisma adapter: email magic link (Nodemailer; in dev the link is printed to the console), Google. `OtpProvider` interface + `MockOtpProvider` (code is logged, fixed `000000` in test)
- Zod everywhere (form + server action + route handler); next-intl (FR default, EN)
- Vitest (unit/logic, with a real test Postgres DB for service tests), Playwright (E2E)

## Architecture
```
app/                     routes (server components by default; client components only for interactive bits)
  (site)/…               public + user pages
  admin/…                moderator/admin area (role-guarded in layout + in every action)
  api/auth, api/webhooks/payments/[provider], api/cron/{release,guide-prices,expire-offers}
lib/
  money.ts               fee/commission/payout math (pure, unit-tested)
  orders/stateMachine.ts all order transitions + side effects table (pure core + tested)
  orders/service.ts      transactional ops: createOrder, markPaid, ship, deliver, confirm, dispute, resolve, autoRelease
  payments/              PaymentProvider interface, MockProvider (default), KonnectProvider (stub), HMAC webhook verification
  search/                SearchService interface, PostgresSearchService (tsvector + GIN), later MeilisearchService
  storage/               StorageAdapter interface, LocalDiskAdapter (dev, /public/uploads), S3Adapter (S3-compatible)
  chat/mask.ts           phone/email/URL masking regexes (unit-tested)
  rateLimit.ts           Postgres-backed fixed-window limiter (works on serverless), behind an interface
  audit.ts               AuditLog writer
  auth/, otp/, validation/ (Zod schemas), i18n/
prisma/schema.prisma, migrations, seed.ts
```
Business logic lives in `lib/`, so server actions and route handlers stay thin and the logic can be tested without the UI.

## Data model: spec models plus these additions
- Auth.js tables: `Account`, `Session`, `VerificationToken`
- `User`: + `phoneVerifiedAt`, `idVerificationStatus` (NONE|PENDING|APPROVED|REJECTED), `idDocumentKey` (private storage), `completedSales` (denormalized)
- `Listing`: + `serialPhotoIndex` (which photo shows the serial sticker), `testedRevokedAt/By`, `flagged`, `searchVector` (generated tsvector, raw-SQL migration), `updatedAt`
- `Offer`: + `expiresAt` (48 h), `createdAt`
- `Order`: + `trackingNumber`, `paidAt`, `shippedAt`, `completedAt`, `payoutAt`, `offerId?`, `createdAt`; `handoverCode` only for MEETUP
- `Payment`: + `kind` (CHARGE|PAYOUT|REFUND), `rawWebhook` Json, `createdAt`
- `Thread` (listingId, buyerId, sellerId), `Message` (threadId, senderId, body, flagged, createdAt)
- New: `AuditLog` (actorId, action, entity, entityId, data, createdAt), `Setting` (key/value Json for fees: commission %, min, protection %, fixed, shipping, COD cap, release hours, new-seller hold), `RateLimit`, `OrderEvent` (status timeline), `Report` (user-flagged listings)

## Business rules → where they live
| Rule | Implementation |
|---|---|
| Commission 7% (min 3), protection 2% + 1, shipping 8, COD < 150 | `lib/money.ts`, values read from `Setting` with spec defaults |
| Escrow 72 h then auto-release | `releaseAt = deliveredAt + 72h`; `/api/cron/release` (secured by `CRON_SECRET`) completes orders past `releaseAt` |
| New seller (< 3 completed sales) +48 h | `payoutAt = completedAt + 48h` (else `= completedAt`); the cron also pays out (`Payment PAYOUT`) when `payoutAt` has passed |
| Listing RESERVED / SOLD / back to ACTIVE | side effects of state-machine transitions, run in the same DB transaction |
| `tested` | derived when the listing is saved: evidence.length ≥ 1 and not revoked by a moderator |
| Price guide warning > +10% | shared `priceVerdict()` used in the sell form (live) and on the listing page |
| Chat masking | `chat/mask.ts`; a masked message is stored masked, `flagged = true`, and goes to the moderation queue |
| Guide price nightly | `/api/cron/guide-prices`: median of COMPLETED `itemTnd` per model over the last 90 days (keeps the current value if there are fewer than 3 sales) |
| Webhook signatures | HMAC-SHA256 over the raw body, constant-time compare; idempotent on `providerRef` |

## Order state machine (`lib/orders/stateMachine.ts`)
```
PENDING_PAYMENT ─pay ok→ PAID ─ship→ SHIPPED ─deliver→ DELIVERED ─confirm/auto→ COMPLETED
PENDING_PAYMENT ─fail/cancel→ CANCELLED          DELIVERED ─dispute→ DISPUTED ─refund→ REFUNDED
                                                                              └release→ COMPLETED
```
Each transition is declared with: allowed actor (buyer/seller/system/moderator), guards (e.g. dispute only before `releaseAt`) and side effects (listing status, payment status, timestamps). Illegal transitions throw `IllegalTransitionError`. Covered by a full unit-test matrix.

## Phases (one commit each, pushed to `claude/ecospare-mvp-spec-0sda20`)
1. **Setup:** scaffold Next 15 + Tailwind + Prisma + Auth.js; full schema + migration (with tsvector); seed (17 models, 5 sellers, 16 listings, plus placeholder SVG photos); base layout (header, search, footer, mobile nav); `.env.example`; Vitest set up.
2. **Catalog & listings:** sell flow (category → model with specs filled in → condition → price with live guide warning + net payout → evidence hints per category → 3–8 photos via the storage adapter, serial photo marked), edit, listing page, `/browse` (FTS + filters + sorts including best deal + pagination), home page.
3. **Checkout & escrow:** money lib + tests, state machine + tests, PaymentProvider/Mock/Konnect stub + webhook route, checkout page, `/orders` + `/orders/[id]` (timeline, ship + tracking, deliver/handover code, confirm), cron routes + `vercel.json`.
4. **Trust:** chat (threads per listing, masking, rate-limited), offers (make/accept/decline/expire → checkout at the offer price), reviews (one per side per order, updates the rating aggregates), disputes (open with evidence photos), ID verification request + phone OTP, `/u/[id]`.
5. **Admin:** moderation queue (flagged messages, reported listings, revoke tested, remove listing), disputes (refund/release with notes), user verification, catalog editor, fee settings, stats (GMV, orders, dispute rate); everything audit-logged.
6. **Polish:** next-intl FR/EN for all strings, `dir` attribute ready for RTL (logical Tailwind properties `ms-/me-/ps-`), PWA manifest + icons, a11y pass (labels, focus ring, 44 px targets), Playwright specs (browse → buy → ship → deliver → confirm; dispute → moderator resolves both ways; sell → publish → Tested badge), README (local setup, env, deploy to Vercel + Neon, crons).

**Done** = `npm run build`, `npm test` and `npx playwright test` pass against a local Postgres.

## Decisions & open questions (defaults I'll use unless you say otherwise)
1. **Who marks DELIVERED?** Meet-up: the seller enters the buyer's 4-digit handover code, which sets DELIVERED. Courier: there's no courier integration yet, so the buyer taps "I received it" (or the seller/admin marks it via a mock courier webhook `POST /api/webhooks/courier`). If neither happens, admins can force it. OK?
2. **Cash on delivery and escrow:** COD has no online charge. Order goes PENDING_PAYMENT → PAID right away (listing RESERVED) with a `Payment{provider:"COD", status:PENDING}`; the courier collects the cash at delivery (Payment → HELD), and then the normal 72 h window applies. COD is only offered with COURIER delivery and for items under 150 TND.
3. **Completion vs. payout:** "COMPLETED (released)" means the buyer side is closed. For new sellers the payout to the seller (`Payment PAYOUT` RELEASED) happens 48 h after completion. The seller sees "Net payout: X TND, available on <date>".
4. **Refund and the listing:** following the spec, a REFUNDED order sets the listing back to ACTIVE. For a disputed physical item the moderator gets a checkbox "relist" (default on), because the item may be faulty. OK?
5. **Rounding:** fees rounded to the nearest millime (0.001 TND); displayed with 3 decimals only when needed (e.g. `820 TND`, `17,400 TND`).
6. **Locale routing:** cookie-based locale (no `/fr` or `/en` prefix), so the URLs stay exactly as in the spec.
7. **Login in E2E tests:** a dev/test-only "instant login" credentials provider, enabled only when `AUTH_DEV_LOGIN=true` and `NODE_ENV !== "production"`. Magic link and Google stay the real flows.
8. **Serial sticker photo:** this can't be verified automatically. The seller must mark which photo shows the sticker, and moderators can see it.
9. **Crons on Vercel:** the Hobby plan allows only daily crons. Auto-release is set to hourly in `vercel.json` (needs Pro), or it can be called by any external pinger with `CRON_SECRET`; noted in the README.
10. **Images:** seed listings use generated SVG placeholders (no real product photos).

Reply "OK" (plus any corrections to the list above) and I'll start Phase 1.
