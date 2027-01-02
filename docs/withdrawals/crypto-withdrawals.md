# Crypto withdrawals — Phase 7.6C

## Supported payout choices

The initial withdrawal flow supports only:

| Investor selection | Required network | Address format |
| --- | --- | --- |
| USDT | TRC20 / TRON mainnet | TRON Base58Check address |
| BTC | Bitcoin mainnet | Bitcoin Base58Check or Bech32/Bech32m address |

The backend rejects unsupported asset/network combinations, testnet Bitcoin addresses, malformed addresses and invalid address checksums. Address validation does not prove wallet ownership; investors must verify their own destination address.

## Investor workflow

1. The investor enters a withdrawal amount in USD and selects USDT TRC20 or BTC.
2. The investor supplies the destination address.
3. The server validates the authenticated investor, active USD wallet, current approved KYC application, amount policy, address and request limits.
4. The server checks the configured minimum, hard maximum and current available ledger balance, then atomically transfers the requested USD_TEST amount from the investor's available ledger account to the reserved ledger account.
5. A pending withdrawal request and an append-only audit event are created in the same Convex mutation.
6. The investor can cancel only while the request remains pending. Cancellation reverses the original reservation.

The initial minimum request is $1.00 and the maximum is $10,000.00. An administrator can change the minimum from the withdrawal queue; the setting is persisted in Convex, audited with the administrator and timestamp, and enforced server-side for every new request. Existing requests are not changed. The investor form prevents entering more than the available balance, while the Convex mutation independently rechecks the live available ledger balance before reserving funds. Each investor may have at most three active requests, five requests in a rolling hour and ten in a rolling 24-hour period.

## Admin workflow

The protected KYC review workspace is available at `/admin/kyc`; the protected payout queue is available at `/admin/withdrawals`. Only active accounts with the `admin` or `super_admin` role can read or mutate either queue. KYC evidence is served through a same-origin, no-store endpoint that revalidates the administrator session for every image request. The investor reaches `/withdrawals` from the Withdraw action inside the wallet; there is no separate bottom-navigation item.

Allowed transitions:

- `pending → under_review`
- `under_review → approved`
- `approved → processing`
- `processing → completed`
- `processing → failed` (only after the admin confirms no transfer occurred)
- `processing → under_review` (for an unresolved transfer)
- `pending / under_review / approved → rejected`

Rejecting, cancelling or definitively failing a request reverses its reservation and returns the USD amount to the investor's available balance. A request with an uncertain on-chain outcome must remain in processing or return to review; do not release its reserved balance.

To complete a request, the admin must record:
- the crypto amount received by the investor;
- the effective USD-per-crypto exchange rate;
- the 32-byte transaction hash; and
- an explicit confirmation that the transfer is visible and sufficiently confirmed on the selected chain.

The backend reconciles the recorded amount and rate against the reserved USD request with a one-cent rounding tolerance. The transaction hash is unique across completed requests.

## Custody and execution boundary

This phase is a manual payout workflow. It does **not** connect to a crypto wallet, hold private keys, sign transactions, broadcast transactions, query a blockchain node or automatically send crypto. An authorized operator makes the transfer using the company's separately controlled treasury, verifies it on-chain, then records the result in the admin queue.

The ledger remains denominated in simulated `USD_TEST`. Marking a request completed consumes the reserved USD_TEST liability. It does not move real fiat or crypto. Live payouts remain disabled.

## Legacy bank beneficiary data

The public bank-beneficiary Convex module has been retired and the investor UI no longer offers bank withdrawals. Existing beneficiary tables and encrypted records remain in the schema for retention and audit continuity; this change does not delete those records. Their retention or deletion should be handled as a separate data-retention decision.

## Development configuration

The request workflow retains the existing fail-closed sandbox gate:

- `WITHDRAWAL_PROVIDER=mock`
- `WITHDRAWAL_ENVIRONMENT=sandbox`
- `WITHDRAWAL_DEV_ENABLED=true`
- `WITHDRAWAL_LIVE_ENABLED=false`

KYC must also be enabled and the investor's latest application must be approved and current. An administrator reviews submitted applications in `/admin/kyc`; approval is blocked if the submitted profile snapshot, eligibility checks, or required document integrity checks no longer pass. Admin sign-in uses the existing email OTP flow; the admin email must be permitted by the current authentication email policy.

The development KYC flow requires `AUTH_SESSION_PREVIEW_ENABLED=true`, `KYC_DEV_ENABLED=true`, `KYC_DEV_SUBMISSION_ENABLED=true`, `KYC_DEV_DOCUMENT_UPLOADS_ENABLED=true`, `KYC_DEV_SELFIE_UPLOADS_ENABLED=true`, and a configured `KYC_DEV_ALLOWED_COUNTRIES` allowlist. Use synthetic test data only.

## Local verification

After pulling the branch:

```bash
npx convex codegen
npm run typecheck
npx vitest run tests/kyc-review-policy.test.ts tests/withdrawal-policy.test.ts tests/crypto-withdrawal-policy.test.ts tests/withdrawal-beneficiary-crypto.test.ts tests/withdrawal-beneficiary-policy.test.ts
npm run build
```
