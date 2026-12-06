# Ecospare

Marketplace for used PC parts in Tunisia (TND) with a structured catalog, condition evidence and escrow payments.
See `PLAN.md` for the build plan. Full setup/deploy docs land in Phase 6.

```bash
npm install
cp .env.example .env         # set DATABASE_URL, AUTH_SECRET; AUTH_DEV_LOGIN=true for local dev
npx prisma migrate deploy && npm run db:seed
npm run dev
```
