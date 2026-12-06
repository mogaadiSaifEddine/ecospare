# Ecospare

Marketplace for used PC parts in Tunisia: prices in TND, a structured catalog with guide prices, evidence of condition ("Testé" badge), escrow payments, chat with contact masking, offers, reviews, disputes and a moderation back-office. The UI is French first, with English available, mobile-first and installable as a PWA.

See [`PLAN.md`](PLAN.md) for the architecture and the decisions made when interpreting the spec.

## Stack

- **Next.js 15** (App Router, TypeScript strict, Server Actions), **Tailwind CSS v4**, PWA manifest + small service worker (offline page)
- **PostgreSQL + Prisma 6**. Money is stored as `Decimal(12,3)` (TND has 3 decimals); all fee math in [`lib/money.ts`](lib/money.ts) uses integer millimes
- **Auth.js v5**: email magic link (Nodemailer) + Google; phone OTP behind an `OtpProvider` interface (mock provider)
- **Search**: Postgres full-text search (GIN expression index) behind `SearchService`
- **Storage**: `StorageAdapter` with local disk and S3-compatible adapters; images are re-encoded to WebP with metadata stripped
- **Payments**: `PaymentProvider` with `MockProvider` (default), a `KonnectProvider` stub and a cash-on-delivery provider; payments are confirmed **only by webhook**
- **next-intl** (cookie-based locale, FR default, EN), Zod validation everywhere, Postgres-backed rate limiter, audit log
- **Vitest** (unit + integration against a real Postgres) and **Playwright** (E2E + axe accessibility checks)

## Local setup

Requirements: Node 20+, PostgreSQL 14+.

```bash
npm install
cp .env.example .env
#   set DATABASE_URL / DIRECT_URL, AUTH_SECRET (npx auth secret)
#   set AUTH_DEV_LOGIN=true to get the instant-login form on /login
npx prisma migrate deploy
npm run db:seed          # wipes the DB, then loads the catalog, users, listings and past orders
npm run dev              # http://localhost:3000
```

Without `EMAIL_SERVER`, magic links are printed to the server console. Without Google credentials the Google button is hidden.

### Seed accounts (all `@ecospare.test`)

| Email | Role |
|---|---|
| `admin@ecospare.test` | Admin |
| `mod@ecospare.test` | Moderator |
| `buyer@ecospare.test`, `buyer2@ecospare.test` | Buyers |
| `amine@`, `sarra@`, `youssef@`, `ines@`, `mehdi@` | Sellers (Tunis, Ariana, Sfax, Sousse, Nabeul). `youssef` has 0 sales, so the new-seller payout hold applies to him |

With `AUTH_DEV_LOGIN=true` you can sign in as any of them from `/login` without email.

### Mock payments

With `PAYMENT_PROVIDER=mock`, checkout redirects to `/pay/mock/<id>`, a fake gateway page with "succeed" and "fail" buttons. Each button sends a **signed webhook** (`x-mock-signature`, HMAC-SHA256 with `MOCK_WEBHOOK_SECRET`) to `/api/webhooks/payments/mock`, exactly like a real provider would. The order changes state only when that webhook arrives.

## Business rules (defaults, editable at `/admin/fees`)

| Rule | Value |
|---|---|
| Seller commission | 7%, min 3 TND (deducted from the payout) |
| Buyer protection | 2% + 1 TND |
| Shipping | 8 TND by courier; meet-ups are free, with a 4-digit handover code |
| Cash on delivery | courier only, item price < 150 TND |
| Escrow | 72 h after delivery, then auto-release |
| New sellers (< 3 sales) | payout 48 h after completion |
| Price warning | asking price > 10% above the guide price |
| Guide price | nightly: median of completed sales over 90 days (needs ≥ 3 sales) |

The order state machine lives in [`lib/orders/stateMachine.ts`](lib/orders/stateMachine.ts). Each transition declares the actors allowed, its guards and its side effects (listing RESERVED/SOLD/ACTIVE, payment HELD/RELEASED/REFUNDED, timestamps). Transitions are applied in a transaction with an optimistic status check ([`lib/orders/service.ts`](lib/orders/service.ts)).

## Tests

```bash
npm test             # Vitest: unit + integration, uses the DB in .env.test (name must contain "test")
npm run test:e2e     # Playwright: builds the app and runs it on :3200 against the DB in .env.e2e
```

Create the databases once, then the test setups run the migrations themselves:

```bash
createdb ecospare_test && createdb ecospare_e2e
```

The Playwright web server runs `migrate deploy`, reseeds the E2E database, builds and starts the app with `AUTH_DEV_LOGIN=true E2E_TEST=true RATE_LIMIT_DISABLED=true OTP_MOCK_FIXED=true`. Set `PW_CHROMIUM_PATH` to use a specific Chromium binary. The specs cover:

- browse → buy (courier + card) → ship → received → confirm → review → seller payout; failed payment
- dispute → moderator refunds (listing relisted) / moderator releases
- sell → price warning → evidence → photos → publish → "Testé" badge → found in browse; moderator revokes "Testé"
- axe scan (no serious/critical WCAG 2 A/AA issues) on the main pages, FR ↔ EN switch, manifest
- mobile: 44 px bottom-nav targets, filters panel

Other checks: `npm run typecheck`, `npm run lint`, `npm run build`.

## Environment variables

All of them are listed with comments in [`.env.example`](.env.example). The ones that matter:

| Variable | Notes |
|---|---|
| `DATABASE_URL`, `DIRECT_URL` | Pooled URL for the app, direct URL for migrations (Neon/Supabase give you both) |
| `AUTH_SECRET`, `AUTH_URL`, `AUTH_TRUST_HOST` | Auth.js. `AUTH_URL` must match the public origin |
| `APP_URL` | Public origin, used for webhook/return URLs and metadata |
| `AUTH_GOOGLE_ID/SECRET`, `EMAIL_SERVER`, `EMAIL_FROM` | Optional sign-in methods |
| `AUTH_DEV_LOGIN` | Instant login. Never enabled on Vercel production or in production builds (unless `E2E_TEST=true`) |
| `PAYMENT_PROVIDER` | `mock` (default) or `konnect` |
| `MOCK_WEBHOOK_SECRET` | HMAC secret for the mock gateway |
| `KONNECT_API_URL/API_KEY/WALLET_ID` | Konnect stub, see below |
| `STORAGE_DRIVER` | `local` (default) or `s3`; with `s3`, set `S3_*` |
| `CRON_SECRET` | Bearer token required by `/api/cron/*` |
| `COURIER_WEBHOOK_SECRET` | HMAC secret for `POST /api/webhooks/courier` (marks courier orders delivered) |
| `OTP_MOCK_FIXED` | Mock OTP always `000000` (tests only) |
| `RATE_LIMIT_DISABLED` | Tests only |

## Deploying (Vercel + Neon or Supabase)

1. **Database.** Create a Neon project (or a Supabase project). Use the pooled connection string as `DATABASE_URL` (Neon: the `-pooler` host with `?sslmode=require`; Supabase: the port 6543 pooler URL with `?pgbouncer=true`) and the direct one as `DIRECT_URL`.
2. **Storage.** Local disk does not persist on Vercel. Create a bucket on S3, Cloudflare R2 or Supabase Storage and set `STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`. Listing and dispute photos go under `listings/` and `disputes/` (publicly readable through `S3_PUBLIC_URL`). ID documents go under `private/` and are only ever served through the staff-only `/api/admin/id-document/[userId]` route, so keep that prefix private.
3. **Vercel project.** Import the repository and set the environment variables from `.env.example` (`AUTH_DEV_LOGIN=false`). The `build` script runs `prisma generate && next build`.
4. **Migrations.** Run `npx prisma migrate deploy` against `DIRECT_URL`, either once from your machine or as part of the build command (`prisma migrate deploy && npm run build`). Seed only non-production environments: `npm run db:seed` **wipes the database**.
5. **Google sign-in.** Add `https://<your-domain>/api/auth/callback/google` as an authorized redirect URI.
6. **Payments.** Keep `PAYMENT_PROVIDER=mock` until Konnect is integrated (below).

### Scheduled jobs (not scheduled yet)

No Vercel crons are configured for now (`vercel.json` has none), so the app deploys on the Hobby plan. The job routes exist and are protected by `CRON_SECRET`:

| Route | Intended schedule | Job |
|---|---|---|
| `/api/cron/release` | hourly | auto-release orders past the 72 h window, pay out sellers whose hold has ended, cancel checkouts abandoned for more than 2 h, expire offers |
| `/api/cron/guide-prices` | daily | recompute guide prices |

**Until something calls them, nothing happens automatically:** orders stay DELIVERED after the 72 h window until the buyer confirms or staff resolve them, payouts are not released, offers do not expire and guide prices stay at their seeded values. Call them by hand, or from any external scheduler (GitHub Actions, cron-job.org, …):

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/release
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/cron/guide-prices
```

The jobs are idempotent, so calling them more often is safe. To use Vercel Cron later, add a `crons` array to `vercel.json` (hourly schedules need the Pro plan; Hobby allows daily ones only).

### Konnect (stub)

[`lib/payments/konnect.ts`](lib/payments/konnect.ts) follows the shape of Konnect's v2 API: `POST /payments/init-payment`, then a webhook `GET ?payment_ref=…`. Konnect webhooks are not signed, so the provider checks a webhook by fetching the payment from the API with the API key. It has **not been tested against the Konnect sandbox**. Before going live:

- Check the request/response fields against the current Konnect docs and sandbox.
- Map Konnect statuses to `SUCCEEDED`/`FAILED` and test the amount check.
- Implement payouts and refunds (today `PAYOUT`/`REFUND` payments are recorded with status RELEASED/REFUNDED, and the money has to be moved manually).

Card data never touches Ecospare: the buyer pays on the provider's hosted page.

## Project layout

```
app/            routes (server components by default), server actions next to their pages, admin/ back-office, api/ routes
components/     shared UI
lib/            business logic: money, orders (state machine + service), payments, search, storage, chat, trust, admin, otp
messages/       fr.json, en.json
prisma/         schema, migrations, seed + catalog data
tests/          unit/, integration/ (Vitest), e2e/ (Playwright)
scripts/        placeholder image + icon generators
```

## Known limitations

- Scheduled jobs are not wired up (see *Scheduled jobs*).
- Konnect is a stub (see above). Courier delivery has no real courier integration; `POST /api/webhooks/courier` is the hook for it.
- Only the mock OTP provider ships; plug an SMS gateway into `OtpProvider`.
- The Meilisearch adapter isn't implemented (`SEARCH_DRIVER=postgres` only).
- The UI is RTL-ready (logical CSS properties, `dir` set from the locale), but there is no Arabic translation yet.
