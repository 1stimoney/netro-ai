import type { QueryCtx, MutationCtx } from '../_generated/server';

import type { Doc, Id } from '../_generated/dataModel';

import { ConvexError } from 'convex/values';
import { parseAtomic, ZERO_ATOMIC } from './amounts';

type AccountKind = Doc<'ledgerAccounts'>['kind'];
type NormalSide = Doc<'ledgerAccounts'>['normalSide'];

export const INVESTOR_ACCOUNT_KINDS = [
  'investor_available',
  'investor_pending',
  'investor_reserved',
] as const;

export const PLATFORM_ACCOUNT_KINDS = [
  'platform_custody',
  'platform_settlement_receivable',
  'platform_settlement_payable',
] as const;

export const ACCOUNT_NORMAL_SIDES: Record<AccountKind, NormalSide> = {
  investor_available: 'credit',
  investor_pending: 'credit',
  investor_reserved: 'credit',

  platform_custody: 'debit',
  platform_settlement_receivable: 'debit',
  platform_settlement_payable: 'credit',
};

type AccountIdentity = {
  assetId: Id<'walletAssets'>;
  walletId?: Id<'wallets'>;
  kind: AccountKind;
};

function fail(message: string): never {
  throw new ConvexError(message);
}

// Generate the same key for the same logical account.

export function buildAccountKey(identity: AccountIdentity): string {
  const { assetId, walletId, kind } = identity;

  const investorAccount = kind.startsWith('investor_');

  if (investorAccount !== Boolean(walletId)) {
    fail('Invalid ledger account ownership.');
  }

  return walletId
    ? `wallet:${walletId}:${assetId}:${kind}`
    : `platform:${assetId}:${kind}`;
}

// Validate identity using both existing indexes.

export async function findLedgerAccount(
  ctx: QueryCtx,
  identity: AccountIdentity,
) {
  const accountKey = buildAccountKey(identity);

  const byKey = await ctx.db
    .query('ledgerAccounts')
    .withIndex('by_account_key', (q) => q.eq('accountKey', accountKey))
    .unique();

  const byIdentity = await ctx.db
    .query('ledgerAccounts')
    .withIndex('by_wallet_asset_kind', (q) =>
      q
        .eq('walletId', identity.walletId)
        .eq('assetId', identity.assetId)
        .eq('kind', identity.kind),
    )
    .unique();

  if (!byKey && !byIdentity) {
    return null;
  }

  if (!byKey || !byIdentity || byKey._id !== byIdentity._id) {
    fail('Ledger account identity is inconsistent.');
  }

  if (
    byKey.assetId !== identity.assetId ||
    byKey.walletId !== identity.walletId ||
    byKey.kind !== identity.kind ||
    byKey.normalSide !== ACCOUNT_NORMAL_SIDES[identity.kind]
  ) {
    fail('Invalid ledger account configuration.');
  }

  // Reject malformed or out-of-range balances.
  parseAtomic(byKey.balanceAtomic);

  return byKey;
}

// Read the complete account group.
// A partially missing group is treated as an inconsistency.

export async function readAccountGroup(
  ctx: QueryCtx,
  assetId: Id<'walletAssets'>,
  walletId?: Id<'wallets'>,
): Promise<Doc<'ledgerAccounts'>[] | null> {
  const kinds = walletId ? INVESTOR_ACCOUNT_KINDS : PLATFORM_ACCOUNT_KINDS;

  const accounts = await Promise.all(
    kinds.map((kind) =>
      findLedgerAccount(ctx, {
        assetId,
        walletId,
        kind,
      }),
    ),
  );

  const existing = accounts.filter(
    (account): account is Doc<'ledgerAccounts'> => account !== null,
  );

  if (existing.length === 0) {
    return null;
  }

  if (existing.length !== kinds.length) {
    fail('Ledger account group is incomplete.');
  }

  return existing;
}

// Create a complete account group with zero opening balances.
//
// Only call this when creating a new asset or wallet.
// Existing account groups must never be reset.

export async function createAccountGroup(
  ctx: MutationCtx,
  assetId: Id<'walletAssets'>,
  walletId?: Id<'wallets'>,
) {
  const asset = await ctx.db.get(assetId);

  if (!asset) {
    fail('Ledger asset does not exist.');
  }

  if (walletId) {
    const wallet = await ctx.db.get(walletId);

    if (!wallet || wallet.status !== 'active') {
      fail('Investor wallet is unavailable.');
    }
  }

  const existing = await readAccountGroup(ctx, assetId, walletId);

  if (existing) {
    fail('Ledger account group already exists.');
  }

  const kinds = walletId ? INVESTOR_ACCOUNT_KINDS : PLATFORM_ACCOUNT_KINDS;

  const now = Date.now();

  const accountIds: Id<'ledgerAccounts'>[] = [];

  for (const kind of kinds) {
    const accountId = await ctx.db.insert('ledgerAccounts', {
      accountKey: buildAccountKey({
        assetId,
        walletId,
        kind,
      }),

      assetId,

      ...(walletId ? { walletId } : {}),

      kind,
      normalSide: ACCOUNT_NORMAL_SIDES[kind],

      balanceAtomic: ZERO_ATOMIC,

      createdAt: now,
      updatedAt: now,
    });

    accountIds.push(accountId);
  }

  return accountIds;
}
