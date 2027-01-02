# Netro AI production readiness

## Working branch

Production preparation is isolated on `production-readiness`. Do not merge this branch or point the production deployment at it until the release gates below have passed.

## Current repository blockers

The production-readiness branch has removed the development-only authentication route and identity gates. Existing active accounts can now authenticate in production when the deployment is configured with `AUTH_REGISTRATION_MODE=login_only`.

The remaining blockers are:

1. Production authentication must be deployed with `AUTH_REGISTRATION_MODE=login_only` initially. This permits existing active accounts to sign in while blocking new registration until approved Terms of Service and Privacy Notice links and consent capture are implemented.
2. USD wallet provisioning, deposits, investment accrual and withdrawals still use the `USD_TEST` asset and sandbox-only schema.
3. Flutterwave checkout and transaction verification explicitly require test credentials and mark deposits as simulated.
4. KYC country configuration is named and gated as development configuration.
5. Withdrawal policy identifies the ledger asset as `USD_TEST` and live payouts are disabled.

The authentication changes do not activate deposits, investment funding, KYC approval or crypto payouts.

Setting environment variables alone cannot turn these paths into production financial operations. Keep the production payment, wallet, KYC and payout gates closed until the corresponding code paths and tests are implemented.

## Deployment variable placement

Use `.env.production.example` as a target reference only. Copy values into the relevant hosting dashboards; never commit populated secrets.

### Vercel project environment

Set these for the Production environment:

- `NEXT_PUBLIC_CONVEX_URL`: production Convex deployment's `*.convex.cloud` URL.
- `CONVEX_SITE_URL`: same deployment's `*.convex.site` URL.
- `AUTH_APP_ORIGIN`: exact HTTPS origin of the production website, with no trailing slash.
- `AUTH_REGISTRATION_MODE`: set to `login_only` until the legal pages and registration-consent flow are approved.
- `AUTH_BRIDGE_SECRET`: 32 random bytes encoded as 64 lowercase hexadecimal characters.
- `AUTH_JWT_KEY_ID`: production signing-key identifier, e.g. `netro-prod-v1`.
- `AUTH_JWT_PRIVATE_KEY_B64`: base64-encoded PKCS#8 RSA private key. Keep this only in Vercel.

### Convex production deployment

Set these on the production Convex deployment:

- `CONVEX_SITE_URL`: exact production `*.convex.site` URL; must match the Vercel value.
- `AUTH_REGISTRATION_MODE`: set to `login_only`; keep this in sync with Vercel.
- `AUTH_SESSION_PREVIEW_ENABLED`: set to `false`. Authentication no longer depends on this development flag; keeping it false disables the legacy development wallet and sandbox provisioning paths.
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

Generate a new RSA signing key pair for production. Do not reuse a development key. From a trusted local checkout, run:

```bash
npm run auth:keys:production
```

The script prints three matching values: `AUTH_JWT_KEY_ID`, `AUTH_JWT_PRIVATE_KEY_B64` and `AUTH_JWKS_JSON`. Put the private key only in Vercel, put the public JWKS only in Convex, and set the same key ID in both environments. Treat the terminal output as secret material and do not paste it into chat, issues or commits. The older `scripts/generate-auth-keys.mjs` remains for local development only.

## Production release gates

- [x] Production login and session validation no longer depend on development preview flags.
- [ ] Registration consent links to approved Terms of Service and Privacy Notice; keep registration in `login_only` mode until complete.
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
