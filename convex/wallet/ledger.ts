import type { MutationCtx } from '../_generated/server';
import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError } from 'convex/values';

import { parseAtomic, toAtomicString, MAX_ASSET_DECIMALS } from './amounts';

type Side = 'debit' | 'credit';

type AccountKind = Doc<'ledgerAccounts'>['kind'];

export interface LedgerEntry {
  accountId: Id<'ledgerAccounts'>;
  side: Side;
  amountAtomic: string;
}

export interface LedgerRequest {
  assetId: Id<'walletAssets'>;
  idempotencyKey: string;
  sourceKey: string;
  entries: readonly LedgerEntry[];
}

export interface LedgerReceipt {
  transactionId: Id<'ledgerTransactions'>;
  duplicate: boolean;
}

type WriteRequest = LedgerRequest & {
  reversalOf?: Id<'ledgerTransactions'>;
};

const MAX_POSTINGS = 20;
const ZERO = BigInt(0);

const normalSides: Record<AccountKind, Side> = {
  investor_available: 'credit',
  investor_pending: 'credit',
  investor_reserved: 'credit',

  platform_custody: 'debit',
  platform_settlement_receivable: 'debit',
  platform_settlement_payable: 'credit',
};

function fail(message: string): never {
  throw new ConvexError(message);
}

function validateKey(value: string) {
  if (
    value.length > 200 ||
    value !== value.trim() ||
    !/^[A-Za-z0-9][A-Za-z0-9:._/-]*$/.test(value)
  ) {
    fail('Invalid ledger reference.');
  }
}

function validateEntries(entries: readonly LedgerEntry[]) {
  if (entries.length < 2 || entries.length > MAX_POSTINGS) {
    fail('A ledger transaction requires 2 to 20 postings.');
  }

  const seen = new Set<Id<'ledgerAccounts'>>();

  let debits = ZERO;
  let credits = ZERO;

  for (const entry of entries) {
    if (seen.has(entry.accountId)) {
      fail('An account may appear only once per transaction.');
    }

    seen.add(entry.accountId);

    const amount = parseAtomic(entry.amountAtomic);

    if (amount <= ZERO) {
      fail('Posting amounts must be positive.');
    }

    if (entry.side === 'debit') {
      debits += amount;
    } else if (entry.side === 'credit') {
      credits += amount;
    } else {
      fail('Invalid accounting side.');
    }
  }

  if (debits !== credits) {
    fail('Ledger transaction is not balanced.');
  }

  const sorted = [...entries].sort((a, b) =>
    a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0,
  );

  return {
    entries: sorted,
    totalAtomic: toAtomicString(debits),
  };
}

// Retrieve existing postings in canonical account order.

async function readPostings(
  ctx: MutationCtx,
  transactionId: Id<'ledgerTransactions'>,
) {
  const records = await ctx.db
    .query('ledgerPostings')
    .withIndex('by_transaction', (q) => q.eq('transactionId', transactionId))
    .take(MAX_POSTINGS + 1);

  if (records.length > MAX_POSTINGS) {
    fail('Ledger posting limit exceeded.');
  }

  return records.sort((a, b) =>
    a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0,
  );
}

// Check both duplicate-prevention references.

async function findExistingTransaction(
  ctx: MutationCtx,
  request: WriteRequest,
  entries: readonly LedgerEntry[],
  totalAtomic: string,
): Promise<LedgerReceipt | null> {
  const byIdempotency = await ctx.db
    .query('ledgerTransactions')
    .withIndex('by_idempotency_key', (q) =>
      q.eq('idempotencyKey', request.idempotencyKey),
    )
    .unique();

  const bySource = await ctx.db
    .query('ledgerTransactions')
    .withIndex('by_source_key', (q) => q.eq('sourceKey', request.sourceKey))
    .unique();

  if (!byIdempotency && !bySource) {
    return null;
  }

  if (!byIdempotency || !bySource || byIdempotency._id !== bySource._id) {
    fail('Ledger reference conflict.');
  }

  const existing = byIdempotency;

  if (
    existing.assetId !== request.assetId ||
    existing.kind !== (request.reversalOf ? 'reversal' : 'posting') ||
    existing.reversalOf !== request.reversalOf ||
    existing.totalAtomic !== totalAtomic ||
    existing.postingCount !== entries.length
  ) {
    fail('Ledger reference already belongs to another operation.');
  }

  const stored = await readPostings(ctx, existing._id);

  const sameEntries =
    stored.length === entries.length &&
    stored.every((posting, index) => {
      const entry = entries[index];

      return (
        posting.accountId === entry.accountId &&
        posting.assetId === request.assetId &&
        posting.side === entry.side &&
        posting.amountAtomic === entry.amountAtomic
      );
    });

  if (!sameEntries) {
    fail('Ledger reference reused with different postings.');
  }

  return {
    transactionId: existing._id,
    duplicate: true,
  };
}

// Resolve and validate the referenced accounting account.

async function requireLedgerAccount(
  ctx: MutationCtx,
  entry: LedgerEntry,
  assetId: Id<'walletAssets'>,
) {
  const account = await ctx.db.get(entry.accountId);

  if (!account || account.assetId !== assetId) {
    fail('Ledger account is unavailable for this asset.');
  }

  if (account.normalSide !== normalSides[account.kind]) {
    fail('Ledger account has an invalid normal side.');
  }

  const investorAccount = account.kind.startsWith('investor_');

  if (investorAccount !== Boolean(account.walletId)) {
    fail('Invalid ledger account ownership.');
  }

  if (account.walletId) {
    const wallet = await ctx.db.get(account.walletId);

    if (!wallet || wallet.status !== 'active') {
      fail('The investor wallet is not active.');
    }

    const owner = await ctx.db.get(wallet.userId);

    if (!owner || owner.role !== 'investor' || owner.status !== 'active') {
      fail('The investor account is not active.');
    }
  }

  // Fail closed if provisioning created duplicate accounts.

  const logicalAccount = await ctx.db
    .query('ledgerAccounts')
    .withIndex('by_wallet_asset_kind', (q) =>
      q
        .eq('walletId', account.walletId)
        .eq('assetId', assetId)
        .eq('kind', account.kind),
    )
    .unique();

  if (logicalAccount?._id !== account._id) {
    fail('Ledger account identity is inconsistent.');
  }

  const keyedAccount = await ctx.db
    .query('ledgerAccounts')
    .withIndex('by_account_key', (q) => q.eq('accountKey', account.accountKey))
    .unique();

  if (keyedAccount?._id !== account._id) {
    fail('Ledger account key is inconsistent.');
  }

  return account;
}

// Calculate a new account balance using its normal side.

function calculateBalance(account: Doc<'ledgerAccounts'>, entry: LedgerEntry) {
  const balance = parseAtomic(account.balanceAtomic);
  const amount = parseAtomic(entry.amountAtomic);

  const next =
    entry.side === account.normalSide ? balance + amount : balance - amount;

  if (next < ZERO) {
    fail('Insufficient ledger account balance.');
  }

  // Enforces the maximum supported atomic amount.
  return toAtomicString(next);
}

// Private accounting writer.
// Must execute inside a single Convex mutation.

async function writeTransaction(
  ctx: MutationCtx,
  request: WriteRequest,
): Promise<LedgerReceipt> {
  validateKey(request.idempotencyKey);
  validateKey(request.sourceKey);

  const { entries, totalAtomic } = validateEntries(request.entries);

  // Return an identical committed transaction on retry.
  const existing = await findExistingTransaction(
    ctx,
    request,
    entries,
    totalAtomic,
  );

  if (existing) return existing;

  const asset = await ctx.db.get(request.assetId);

  if (!asset || asset.status !== 'enabled') {
    fail('The ledger asset is not enabled.');
  }

  if (
    !Number.isInteger(asset.decimals) ||
    asset.decimals < 0 ||
    asset.decimals > MAX_ASSET_DECIMALS
  ) {
    fail('Invalid ledger asset precision.');
  }

  if (request.reversalOf) {
    const previousReversal = await ctx.db
      .query('ledgerTransactions')
      .withIndex('by_reversal_of', (q) =>
        q.eq('reversalOf', request.reversalOf),
      )
      .unique();

    if (previousReversal) {
      fail('The original transaction has already been reversed.');
    }
  }

  const updates: {
    account: Doc<'ledgerAccounts'>;
    entry: LedgerEntry;
    nextBalance: string;
  }[] = [];

  const investorWallets = new Set<Id<'wallets'>>();

  // Validate all accounts and balances before any writes.

  for (const entry of entries) {
    const account = await requireLedgerAccount(ctx, entry, request.assetId);

    if (account.walletId) {
      investorWallets.add(account.walletId);
    }

    const nextBalance = calculateBalance(account, entry);

    updates.push({
      account,
      entry,
      nextBalance,
    });
  }

  if (investorWallets.size > 1) {
    fail('Cross-investor transfers are not supported.');
  }

  const now = Date.now();

  const transactionId = await ctx.db.insert('ledgerTransactions', {
    assetId: request.assetId,

    kind: request.reversalOf ? 'reversal' : 'posting',

    idempotencyKey: request.idempotencyKey,
    sourceKey: request.sourceKey,

    totalAtomic,
    postingCount: entries.length,

    ...(request.reversalOf ? { reversalOf: request.reversalOf } : {}),

    createdAt: now,
  });

  for (const update of updates) {
    const { account, entry, nextBalance } = update;

    await ctx.db.insert('ledgerPostings', {
      transactionId,

      accountId: account._id,
      assetId: request.assetId,

      side: entry.side,
      amountAtomic: entry.amountAtomic,

      balanceBeforeAtomic: account.balanceAtomic,
      balanceAfterAtomic: nextBalance,

      createdAt: now,
    });

    await ctx.db.patch(account._id, {
      balanceAtomic: nextBalance,
      updatedAt: now,
    });
  }

  return {
    transactionId,
    duplicate: false,
  };
}

// Server-only posting helper.
// This is NOT a registered Convex mutation.

export async function postLedgerTransaction(
  ctx: MutationCtx,
  request: LedgerRequest,
): Promise<LedgerReceipt> {
  // Explicit construction prevents extra runtime properties
  // from being forwarded into the private reversal writer.

  return await writeTransaction(ctx, {
    assetId: request.assetId,
    idempotencyKey: request.idempotencyKey,
    sourceKey: request.sourceKey,
    entries: request.entries,
  });
}

// Server-only full reversal helper.

export async function reverseLedgerTransaction(
  ctx: MutationCtx,
  request: {
    transactionId: Id<'ledgerTransactions'>;
    idempotencyKey: string;
    sourceKey: string;
  },
): Promise<LedgerReceipt> {
  const original = await ctx.db.get(request.transactionId);

  if (!original || original.kind !== 'posting') {
    fail('The original transaction cannot be reversed.');
  }

  const postings = await readPostings(ctx, original._id);

  if (
    postings.length !== original.postingCount ||
    postings.some((posting) => posting.assetId !== original.assetId)
  ) {
    fail('Original ledger transaction is inconsistent.');
  }

  const entries: LedgerEntry[] = postings.map((posting) => ({
    accountId: posting.accountId,
    side: posting.side === 'debit' ? 'credit' : 'debit',
    amountAtomic: posting.amountAtomic,
  }));

  const validated = validateEntries(entries);

  if (validated.totalAtomic !== original.totalAtomic) {
    fail('Original ledger transaction total is inconsistent.');
  }

  return await writeTransaction(ctx, {
    assetId: original.assetId,

    idempotencyKey: request.idempotencyKey,
    sourceKey: request.sourceKey,

    reversalOf: original._id,

    entries,
  });
}
