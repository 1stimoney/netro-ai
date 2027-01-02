# Netro AI production readiness

## Working branch

Production preparation is isolated on `production-readiness`. Do not merge this branch or point the production deployment at it until the release gates below have passed.

## Current repository blockers

The current application is still a development/simulation build:

1. The Next.js authentication session and token routes reject requests outside `NODE_ENV=development`.
2. The Convex authentication gateway and identity resolvers are coupled to `AUTH_SESSION_PREVIEW_ENABLED`.
3. The default registration policy is test-only; the only multi-user mode is explicitly development mode.
4. USD wallet provisioning, deposits, investment accrual and withdrawals use the `USD_TEST` asset and sandbox-only schema.
5. Flutterwave checkout and transaction verification explicitly require test credentials and mark deposits as simulated.
6. KYC country configuration is named and gated as development configuration.
7. Withdrawal policy identifies the ledger asset as `USD_TEST` and live payouts are disabled.

Setting environment variables alone cannot turn these paths into production financial operations. Keep the production payment, wallet, KYC and payout gates closed until the corresponding code paths and tests are implemented.

## Deployment variable placement

Use `.env.production.example` as a target reference only. Copy values into the relevant hosting dashboards; never commit populated secrets.

### Vercel project environment

Set these for the Production environment:

- `NEXT_PUBLIC_CONVEX_URL`: production Convex deployment's `*.convex.cloud` URL.
- `CONVEX_SITE_URL`: same deployment's `*.convex.site` URL.
- `AUTH_APP_ORIGIN`: exact HTTPS origin of the production website, with no trailing slash.
- `AUTH_BRIDGE_SECRET`: 32 random bytes encoded as 64 lowercase hexadecimal characters.
- `AUTH_JWT_KEY_ID`: production signing-key identifier, e.g. `netro-prod-v1`.
- `AUTH_JWT_PRIVATE_KEY_B64`: base64-encoded PKCS#8 RSA private key. Keep this only in Vercel.

### Convex production deployment

Set these on the production Convex deployment:

- `CONVEX_SITE_URL`: exact production `*.convex.site` URL; must match the Vercel value.
- `AUTH_BRIDGE_SECRET`: exactly the same value as Vercel.
- `AUTH_JWT_KEY_ID`: exactly the same value as Vercel.
- `AUTH_JWKS_JSON`: public JWKS generated from the matching private key; never put the private key here.
- `AUTH_OTP_SECRET`: independent 32-byte random hex secret.
- `AUTH_RATE_LIMIT_SECRET`: another independent 32-byte random hex secret.
- `RESEND_API_KEY`: production Resend API key.
- `EMAIL_DOMAIN`: a domain verified with Resend and configured for SPF/DKIM.
- `EMAIL_AUTH_NAME`: optional display name for authentication emails.
- `FLW_PUBLIC_KEY`, `FLW_SECRET_KEY`, `FLW_SECRET_HASH`: add live credentials only after live USD settlement and ledger code is deployed. The current payment module is sandbox-only.

## Generate independent application secrets

Run each command separately in a trusted terminal and store each output directly in its secret manager:

```bash
openssl rand -hex 32
```

Generate a new RSA signing key pair for production. Do not reuse a development key. The repository's existing `scripts/generate-auth-keys.mjs` is a local development helper; use the production key generator added in this branch after reviewing its output handling.

## Production release gates

- [ ] Production authentication no longer depends on development preview flags.
- [ ] Registration consent links to approved Terms of Service and Privacy Notice.
- [ ] Production admin bootstrap and recovery process is tested.
- [ ] Separate real USD asset and ledger accounts exist; no production transaction can reference `USD_TEST`.
- [ ] Flutterwave live charge verification checks provider transaction ID, reference, amount, currency, status, and settlement/reconciliation state before an idempotent ledger credit.
- [ ] Currency and FX treatment is explicit for NGN card settlements and USD wallet crediting.
- [ ] Manual KYC review is enabled under a production country and document-retention policy.
- [ ] Manual crypto withdrawal requests reserve only real USD ledger funds; admin approval and completion require an audit trail and verified transaction hash.
- [ ] Investment principal, returns and maturity repayment are backed by funded ledger accounts; cron retries cannot duplicate postings.
- [ ] Sandbox seeders, mock payments, test wallets and simulated transaction labels cannot run against production.
- [ ] Production database backups, monitoring, alerting, incident response and reconciliation procedures are tested.
- [ ] Build, typecheck, unit tests, integration tests and production smoke tests pass.

## Financial and legal launch controls

Netro AI should not accept customer funds or publish investment offers until the operator has confirmed the applicable licensing, custody, payment, AML/KYC, consumer-disclosure, tax and data-protection obligations for each country in which it will operate. Obtain qualified local legal/compliance review; this repository checklist is not a regulatory approval.
