# Phase 7.6B — Beneficiary bank account management

## Status

Implemented as a sandbox-only beneficiary registry and simulated verification boundary. This phase does not connect to a bank, resolve account names through a financial institution, create a real payout beneficiary, or transfer money.

## Scope

- USD_TEST beneficiary records only.
- Active, provisioned USD_TEST wallet required.
- Latest KYC application must be approved and still match the current profile revision and KYC policy.
- Account-holder name must match the approved KYC first and last name.
- Third-party beneficiaries are not supported.
- Account details are immutable after creation. Disable and create a new record to change a destination.
- Beneficiary listing never returns the full account number, ciphertext, IV, fingerprint, or encryption key version.
- Disabling is append-audited; beneficiary records are not deleted.

## Data protection

Account numbers are encrypted before persistence with AES-256-GCM using a fresh 96-bit IV and 128-bit authentication tag. Associated authenticated data binds ciphertext to the investor, bank country, and bank code.

A separate HMAC-SHA-256 key creates a per-investor keyed fingerprint for duplicate detection. An unkeyed hash is not used because account numbers have a limited search space.

Persisted fields include ciphertext, IV, last four characters, keyed fingerprint, and encryption key version. Plaintext account numbers must not be written to logs, audit events, analytics, or ordinary query results.

### Required server environment

- `WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_VERSION`: positive integer; defaults to `1`.
- `WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_V1`: 32-byte key encoded as 64 hexadecimal characters. Retain older versioned keys until records have been re-encrypted.
- `WITHDRAWAL_BENEFICIARY_LOOKUP_SECRET`: separate 32-byte HMAC key encoded as 64 hexadecimal characters.
- `WITHDRAWAL_MOCK_BENEFICIARY_VERIFICATION_ENABLED=true`: explicit opt-in to the simulated verification flow.
- The existing Phase 7.6A mock sandbox flags must also be enabled: `WITHDRAWAL_PROVIDER=mock`, `WITHDRAWAL_ENVIRONMENT=sandbox`, `WITHDRAWAL_DEV_ENABLED=true`, and `WITHDRAWAL_LIVE_ENABLED=false`.

Do not use production bank credentials or production secrets for these development flags. Store secrets only in the server-side Convex environment.

## Simulated verification limitation

The Phase 7.6B verification mutation checks that:

1. the record belongs to the authenticated investor;
2. the investor's KYC approval and current identity snapshot remain valid;
3. the encrypted account number can be authenticated and decrypted;
4. the keyed fingerprint and last-four snapshot match;
5. the stored account-holder name still matches the approved KYC name.

It then records a `mock` provider and `synthetic_account_shape` verification method. This is not evidence that the bank account exists, is open, can receive USD, or is controlled by the investor. The API labels the mode as simulated. A real provider adapter and provider-side account-name enquiry are mandatory before production use.

## API surface

- `withdrawals/beneficiaries.current`: investor-owned masked list.
- `withdrawals/beneficiaries.create`: create an immutable pending beneficiary with an idempotency key.
- `withdrawals/beneficiaries.verify`: run the explicitly enabled sandbox verification.
- `withdrawals/beneficiaries.disable`: disable a beneficiary and append an audit event.

Every mutation is owner-scoped and rechecks server-side authorization. Beneficiary records are capped at ten non-disabled entries per investor. Verification attempts are capped at three with a 30-second cooldown.

## Deferred

- Live bank directory and bank-code resolution.
- Real account-name enquiry / account ownership verification.
- Provider beneficiary tokens and provider webhook reconciliation.
- Secure key-management service integration and automated key rotation.
- NGN_TEST beneficiary payouts and any FX conversion.
- Withdrawal request creation, ledger reservation, and payout execution.
- Frontend beneficiary screens.

These are intentionally separate from the sandbox data model and must not be inferred from a simulated `verified` status.
