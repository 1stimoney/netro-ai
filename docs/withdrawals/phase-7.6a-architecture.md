# Phase 7.6A — Withdrawal architecture and policies

## Status

Architecture and sandbox policy foundation only. No withdrawal database tables, investor-facing withdrawal mutations, bank-beneficiary storage, or payout provider integration are introduced in this phase.

## Scope decision

The first implementation targets the existing USD_TEST ledger asset and a mock payout adapter. It does not move real money.

- Currency: USD_TEST only.
- Asset key: `netro-fiat-usd-sandbox-v1`.
- Provider: mock.
- Payout method: simulated bank transfer.
- Fees: disabled; fee is zero in the sandbox.
- Live payouts: disabled.
- Currency conversion: out of scope.
- NGN_TEST remains a separate asset. USD_TEST and NGN_TEST must never be mixed in one ledger transaction.

A future NGN bank payout must use NGN_TEST or a separately designed, explicitly quoted FX conversion transaction. A USD balance must not be silently treated as NGN.

## Sandbox policy

The initial development guardrails are intentionally modest and are not production limits:

| Policy | Sandbox value |
|---|---:|
| Minimum withdrawal | $1.00 |
| Maximum withdrawal | $10,000.00 |
| Concurrent pending withdrawals per investor | 3 |
| Requests per hour | 5 |
| Requests per rolling 24 hours | 10 |
| Fee | $0.00 |
| Third-party beneficiary | Not allowed |
| Verified beneficiary required | Yes |
| Live payout | Disabled |

These values must be reviewed before any live payment feature is enabled. Production limits, fees, payout cutoffs, country availability, and compliance rules require provider, legal, risk, and operational approval.

## Eligibility and authorization

Every withdrawal request must be revalidated on the server. A frontend eligibility flag is never authoritative.

Required checks:

1. Authenticated, active investor and valid, unrevoked session.
2. Active wallet and enabled USD_TEST asset.
3. Latest KYC application is approved.
4. KYC identity snapshot still matches the current user and personal-details revision.
5. KYC policy version is current and required evidence remains valid.
6. Beneficiary is verified and belongs to the investor.
7. Beneficiary account-holder name matches the investor's verified legal name. Third-party payouts are excluded initially.
8. Amount is canonical, within policy limits, and no greater than the available ledger balance.
9. Request idempotency key is valid and not reused for a different amount or beneficiary.
10. Per-investor pending, hourly, and rolling 24-hour limits are respected.

If profile or KYC details change after approval, withdrawals must stop until the identity is reviewed again. A frozen, suspended, closed, or otherwise restricted account cannot request or receive a payout.

## Ledger and state machine

A withdrawal request reserves funds before any payout instruction is issued. Reservation, withdrawal record creation, and audit event creation must be one Convex mutation.

### Reserve

| Account | Debit | Credit |
|---|---:|---:|
| Investor available | Amount | — |
| Investor reserved | — | Amount |

This reduces spendable balance while preserving the investor liability in the reserved account.

### Successful payout

Only after the mock provider or, later, a verified live provider confirms success:

| Account | Debit | Credit |
|---|---:|---:|
| Investor reserved | Amount | — |
| Platform custody | — | Amount |

### Definitive failure or eligible cancellation

Release the reservation by reversing the original reservation transaction using the existing `reverseLedgerTransaction` helper. The release and terminal status update must be atomic. Do not create a fresh credit or manually patch account balances.

### Unknown provider outcome

If a provider times out or its status is ambiguous, move the withdrawal to `review_required`. Keep funds reserved. Never release funds solely because an API request timed out; first reconcile the provider's payout reference and final state.

### Statuses

- `requested`: request accepted and funds reserved; provider has not been instructed.
- `processing`: payout instruction accepted or being processed.
- `review_required`: provider outcome or risk state requires an operator decision; funds remain reserved.
- `paid`: provider-confirmed successful payout and final ledger posting.
- `failed`: definitive failure and reservation released.
- `cancelled`: valid cancellation before payout execution and reservation released.

Terminal statuses (`paid`, `failed`, `cancelled`) cannot be reopened. Corrections require a separate, audited operation.

Investor self-cancellation is permitted only while status is `requested`. Once a payout instruction may have been sent, only reconciliation or an authorized operator action may resolve it.

## Beneficiary data and privacy

Phase 7.6B will add beneficiary management.

- Verify bank and account details through a selected provider or bank-account verification service before enabling a beneficiary.
- Store a provider-issued beneficiary token/reference where possible, plus bank name/code, account-holder name, country, currency, masked account number, last four digits, verification status, and timestamps.
- Do not store full account numbers in plaintext in ordinary application records or logs.
- If a provider requires the application to retain account numbers, encrypt them at application level using a dedicated secret/KMS key, record the encryption key version, support rotation, and tightly restrict decryption to the payout service.
- Never expose full account details to investor list queries or administrator screens that do not need them.
- Snapshot the verified beneficiary identifier and relevant masked details on each withdrawal so later beneficiary edits cannot change the destination of an existing request.
- No third-party beneficiaries in the initial release. Name matching and exceptions require a documented compliance policy.

## Provider boundary

The withdrawal domain must depend on a provider adapter, not on Squad or any other provider-specific API shape.

Expected adapter operations:

- verify or create a beneficiary;
- create a payout with a stable idempotency key;
- retrieve payout status by provider reference;
- validate webhook authenticity and replay protection.

The mock adapter is the only enabled adapter in the initial implementation. Provider secrets stay server-side. Provider webhooks must be signature-verified, idempotent, and reconciled against amount, currency, beneficiary, and withdrawal reference before any ledger posting.

A provider API timeout is not proof of payout failure.

## Audit and operational controls

Record append-only status events with actor, previous status, new status, reason code, provider reference where applicable, and timestamp. Investor queries must be scoped to the authenticated owner. Payout execution and status-changing operations must be internal or protected by explicit administrative authorization; never expose a public mutation that can mark a withdrawal paid.

Do not log raw bank details, provider credentials, OTPs, or KYC document content. Rate-limit beneficiary creation and withdrawal requests. Recheck wallet, account, KYC, beneficiary, and balance state inside the mutation that reserves funds.

## Planned implementation sequence

| Phase | Scope |
|---|---|
| 7.6A | Architecture, status model, and sandbox policy — current |
| 7.6B | Beneficiary model, secure storage, and verification boundary |
| 7.6C | Withdrawal schema and investor request/cancel APIs |
| 7.6D | Atomic ledger reservation and release |
| 7.6E | Investor withdrawal interface |
| 7.6F | Mock payout adapter and operator workflow |
| 7.6G | Payout verification and reconciliation |
| 7.6H | Completion, cancellation, failure, and notification handling |
| 7.6I | Integration, security, and concurrency testing |

## Exit criteria for Phase 7.6A

- Sandbox policy is represented in a pure server-side module.
- Amount parsing uses integer atomic units only.
- Status transitions are explicit and terminal states cannot be reopened.
- Mock payout activation fails closed unless all sandbox flags are explicitly set.
- Unit tests cover amount bounds, malformed amounts, transitions, request keys, and environment gating.
- No production payout path or live provider credential is enabled.
