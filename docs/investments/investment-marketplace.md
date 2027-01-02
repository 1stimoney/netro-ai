# Investment marketplace — Phase 7.7

## Scope

This phase implements an administrator-managed investment catalogue, an investor marketplace, USD_TEST principal postings, and scheduled simulated return credits.

It is a development simulation. It does not buy shares, securities, GPUs, compute capacity or other assets; it does not represent ownership or partnership with NVIDIA, Anthropic, OpenAI, Google, Intel or AMD; and its simulated returns are not guaranteed or backed by real-world income.

## Admin setup

1. Open `/admin/investments`.
2. Select **Seed sample investments** to add the six initial themes:
   - NVIDIA GPU Compute Infrastructure
   - Anthropic AI Model Infrastructure
   - OpenAI AI Model Infrastructure
   - Google Gemini AI Compute Infrastructure
   - Intel Data-Centre Compute
   - AMD Ryzen & EPYC Compute
3. Seeding is idempotent by product slug. Existing products and administrator edits are not overwritten.
4. Each seeded product starts as a draft with a zero return rate. It is not visible to investors until an administrator configures its terms and activates it.
5. Set the minimum and maximum USD_TEST principal, the simulated gross return percentage per period, the frequency (daily, weekly or monthly), and the product disclosure.
6. Activate the product when it is ready to appear in `/invest`.

The return percentage is a rate **per selected period**, not an annualized rate. For example, 2.50% with a weekly schedule means 2.50% per weekly cycle in this simulation. The code does not choose a rate on the administrator's behalf. Product updates apply to new positions; each existing position keeps the rate, frequency and product identity captured when it was opened.

## Investor flow

- The investor must have a current, approved KYC application.
- The investor must have an active, prepared USD_TEST wallet.
- The investor chooses an active product and enters an amount within its administrator-set minimum and maximum.
- The server rechecks the product status, amount bounds, KYC snapshot, wallet status and available USD_TEST balance.
- The principal is debited from the investor's available ledger account and credited to the platform settlement-payable account in one balanced ledger transaction.
- A position stores the agreed return rate, frequency, principal and next due timestamp.

The investor's available balance is reduced by the principal. This phase does not yet implement principal maturity, redemption or early exit; an open position remains represented in the investment portfolio.

## Scheduled return processing

Convex schedules `internal.investments.returns.run` every 15 minutes.

- The scheduler queries active positions whose `nextReturnAt` is due.
- Each position is processed in its own internal mutation so a failed or frozen wallet does not block other positions.
- The gross return is calculated using integer arithmetic in USD cents: `principal × rateBps ÷ 10,000`, rounded down to the cent.
- The ledger debits the platform settlement-receivable account and credits the investor's available account.
- The return event, ledger posting and position schedule update commit in the same Convex mutation.
- The scheduler catches up to 12 missed periods per position per run. Additional overdue periods are handled by later runs.
- Monthly due dates are calculated from the original investment start date to avoid month-end schedule drift.

## Duplicate-return protection

Each period has a deterministic key containing the investment ID and scheduled period end timestamp. The system checks the return-event index `by_investment_period` and also posts the ledger transaction with matching period-specific idempotency and source keys.

The return event, ledger transaction and updated `nextReturnAt` are written atomically. Convex retries or overlapping cron executions therefore cannot create a second credit for the same position and period. The ledger independently verifies that an existing idempotency/source reference matches the exact postings before treating a retry as a duplicate.

## Environment and deployment

No new investment-specific Convex environment variables are required. The workflow uses the existing development authentication, KYC and USD_TEST wallet configuration.

After pulling the branch, run:

```bash
npx convex codegen
npm run typecheck
npx vitest run tests/investment-policy.test.ts
npm run build
```

Deploy the Convex functions to the development deployment so the new schema and scheduled cron are registered. Confirm the `process-due-investment-returns` cron appears in the Convex dashboard.

## Production boundary

Before any real-money use, replace the USD_TEST accounting simulation with a funded, audited investment accounting model; establish custody and asset ownership; implement principal maturity/redemption and loss handling; validate and fund return obligations; and obtain jurisdiction-specific legal, licensing, disclosure and compliance review. Do not present the seeded themes as direct investments in the named companies without verified contractual rights.
