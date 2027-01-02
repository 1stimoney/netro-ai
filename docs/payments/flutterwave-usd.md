# Flutterwave USD deposits

## Current implementation state

The investor deposit page uses Flutterwave Inline with currency USD and card-only checkout. The browser stays on Netro AI while the Flutterwave modal is open.

**This implementation is sandbox-only.** It credits the existing simulated USD_TEST ledger and does not collect or represent real funds. Live payments are deliberately rejected by the backend.

## Convex environment variables

Set these in the Convex deployment used by the application:

| Variable | Sandbox value |
| --- | --- |
| PAYMENT_PROVIDER | flutterwave |
| PAYMENT_ENVIRONMENT | sandbox |
| PAYMENT_DEV_ENABLED | true |
| PAYMENT_LIVE_ENABLED | false |
| FLW_PUBLIC_KEY | Flutterwave test public key (FLWPUBK_TEST-...) |
| FLW_SECRET_KEY | Flutterwave test secret key (FLWSECK_TEST-...) |
| FLW_SECRET_HASH | A long random webhook secret hash |

The current simulated USD wallet also requires:

- AUTH_SESSION_PREVIEW_ENABLED=true
- WALLET_DEV_PROVISIONING_ENABLED=true
- WALLET_DEV_FIAT_ENABLED=true

Never place FLW_SECRET_KEY or FLW_SECRET_HASH in NEXT_PUBLIC_* variables or client-side code.

## Flutterwave dashboard webhook

Configure a webhook in Flutterwave Dashboard → Settings → Webhooks:

- URL: https://<your-convex-deployment>.convex.site/flutterwave/webhook
- Event: charge.completed
- Secret hash: exactly the same value as FLW_SECRET_HASH

The webhook validates the verif-hash header, queues processing, and responds after the event is accepted. The backend then calls Flutterwave's transaction verification API. The webhook payload and browser callback are never trusted as proof of payment.

## Verification and credit rules

A deposit is credited only after server-side verification confirms:

- transaction status is successful
- tx_ref matches the server-created deposit reference
- transaction currency is exactly USD
- transaction amount matches the requested amount exactly
- transaction time is within the deposit expiry window
- investor, wallet and ledger accounts remain eligible

The ledger credit uses an idempotency key and a unique provider transaction reference. Duplicate webhooks or callbacks do not create another credit. Mismatched or stale transactions go to review_required. Admins can request a server-side recheck; they cannot manually credit a wallet from the admin panel.

The amount policy is currently $1.00 minimum and $10,000.00 maximum.

## Before enabling live payments

Do not set PAYMENT_LIVE_ENABLED=true in this branch. Live mode requires all of the following first:

1. Production authentication and authorization (the current investor identity service is development-preview-only).
2. A separate production USD asset and investor ledger accounts. Never credit USD_TEST with real money.
3. A verified Flutterwave merchant account with the required USD collection and settlement configuration.
4. A decision on Nigerian-issued Naira cards: Flutterwave states that Naira-card transactions from Nigerian merchants settle in NGN even when the purchase currency is USD. USD wallet liabilities must not be backed by an assumed USD settlement for those transactions.
5. Production handling for refunds, chargebacks, settlement reconciliation, withdrawals, operational monitoring and compliance.

The admin deposit page is available at /admin/deposits.
