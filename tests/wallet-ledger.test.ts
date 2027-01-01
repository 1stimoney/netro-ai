/// <reference types="vite/client" />

import { describe, expect, it } from 'vitest';
import { convexTest } from 'convex-test';

import schema from '../convex/schema';

import type { Doc, Id } from '../convex/_generated/dataModel';

import {
  postLedgerTransaction,
  reverseLedgerTransaction,
  type LedgerRequest,
} from '../convex/wallet/ledger';

import { MAX_ATOMIC } from '../convex/wallet/amounts';

const modules = import.meta.glob([
  '../convex/**/*.{ts,js}',
  '!../convex/**/*.d.ts',
]);

async function setup() {
  const t = convexTest(schema, modules);

  const fixture = await t.run(async (ctx) => {
    const now = Date.now();

    async function createAsset(key: string) {
      return await ctx.db.insert('walletAssets', {
        assetKey: key,
        name: 'Synthetic Test Asset',
        symbol: 'TEST',

        networkKey: 'synthetic',
        assetReference: key,

        decimals: 6,
        status: 'enabled',

        createdAt: now,
        updatedAt: now,
      });
    }

    const assetId = await createAsset('test-asset');
    const otherAssetId = await createAsset('other-test-asset');

    async function createWallet(email: string) {
      const userId = await ctx.db.insert('users', {
        email,

        role: 'investor',
        status: 'active',

        emailVerifiedAt: now,
        profileCompleted: false,

        createdAt: now,
        updatedAt: now,
      });

      return await ctx.db.insert('wallets', {
        userId,
        status: 'active',

        createdAt: now,
        updatedAt: now,
      });
    }

    const walletId = await createWallet('alice@example.invalid');

    const otherWalletId = await createWallet('bob@example.invalid');

    async function createAccount(
      key: string,
      asset: Id<'walletAssets'>,
      kind: Doc<'ledgerAccounts'>['kind'],
      normalSide: Doc<'ledgerAccounts'>['normalSide'],
      owner?: Id<'wallets'>,
    ) {
      return await ctx.db.insert('ledgerAccounts', {
        accountKey: key,
        assetId: asset,

        ...(owner ? { walletId: owner } : {}),

        kind,
        normalSide,
        balanceAtomic: '0',

        createdAt: now,
        updatedAt: now,
      });
    }

    const custody = await createAccount(
      'test:custody',
      assetId,
      'platform_custody',
      'debit',
    );

    const available = await createAccount(
      'test:alice:available',
      assetId,
      'investor_available',
      'credit',
      walletId,
    );

    const reserved = await createAccount(
      'test:alice:reserved',
      assetId,
      'investor_reserved',
      'credit',
      walletId,
    );

    const otherAvailable = await createAccount(
      'test:bob:available',
      assetId,
      'investor_available',
      'credit',
      otherWalletId,
    );

    const otherAssetAccount = await createAccount(
      'other-test:custody',
      otherAssetId,
      'platform_custody',
      'debit',
    );

    return {
      assetId,
      walletId,
      custody,
      available,
      reserved,
      otherAvailable,
      otherAssetAccount,
    };
  });

  const { assetId, custody, available, reserved } = fixture;

  function deposit(
    amountAtomic = '1000',
    reference = 'deposit-1',
  ): LedgerRequest {
    return {
      assetId,

      idempotencyKey: `test:request:${reference}`,
      sourceKey: `test:event:${reference}`,

      entries: [
        {
          accountId: custody,
          side: 'debit',
          amountAtomic,
        },
        {
          accountId: available,
          side: 'credit',
          amountAtomic,
        },
      ],
    };
  }

  function reserve(
    amountAtomic = '250',
    reference = 'reservation-1',
  ): LedgerRequest {
    return {
      assetId,

      idempotencyKey: `test:request:${reference}`,
      sourceKey: `test:event:${reference}`,

      entries: [
        {
          accountId: available,
          side: 'debit',
          amountAtomic,
        },
        {
          accountId: reserved,
          side: 'credit',
          amountAtomic,
        },
      ],
    };
  }

  async function post(request: LedgerRequest) {
    return await t.run((ctx) => postLedgerTransaction(ctx, request));
  }

  async function reverse(
    transactionId: Id<'ledgerTransactions'>,
    reference = 'reversal-1',
  ) {
    return await t.run((ctx) =>
      reverseLedgerTransaction(ctx, {
        transactionId,

        idempotencyKey: `test:request:${reference}`,
        sourceKey: `test:event:${reference}`,
      }),
    );
  }

  async function snapshot() {
    return await t.run(async (ctx) => {
      const accounts = await Promise.all([
        ctx.db.get(custody),
        ctx.db.get(available),
        ctx.db.get(reserved),
      ]);

      const transactions = await ctx.db.query('ledgerTransactions').collect();

      const postings = await ctx.db.query('ledgerPostings').collect();

      return {
        custody: accounts[0]?.balanceAtomic,
        available: accounts[1]?.balanceAtomic,
        reserved: accounts[2]?.balanceAtomic,

        transactions,
        postings,
      };
    });
  }

  return {
    t,
    ...fixture,
    deposit,
    reserve,
    post,
    reverse,
    snapshot,
  };
}

describe('Double-entry financial ledger', () => {
  it('records a balanced deposit from zero balances', async () => {
    const f = await setup();

    const receipt = await f.post(f.deposit());

    expect(receipt.duplicate).toBe(false);

    const state = await f.snapshot();

    expect(state.custody).toBe('1000');
    expect(state.available).toBe('1000');
    expect(state.reserved).toBe('0');

    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);

    expect(state.transactions[0]).toMatchObject({
      kind: 'posting',
      totalAtomic: '1000',
      postingCount: 2,
    });

    const investorPosting = state.postings.find(
      (posting) => posting.accountId === f.available,
    );

    expect(investorPosting).toMatchObject({
      side: 'credit',
      amountAtomic: '1000',
      balanceBeforeAtomic: '0',
      balanceAfterAtomic: '1000',
    });
  });

  it('reserves funds without changing total liabilities', async () => {
    const f = await setup();

    await f.post(f.deposit());
    await f.post(f.reserve());

    const state = await f.snapshot();

    expect(state.available).toBe('750');
    expect(state.reserved).toBe('250');
    expect(state.custody).toBe('1000');

    expect(state.transactions).toHaveLength(2);
    expect(state.postings).toHaveLength(4);
  });

  it('rejects unbalanced postings without writing records', async () => {
    const f = await setup();

    const request = f.deposit();

    await expect(
      f.post({
        ...request,
        entries: [
          request.entries[0],
          {
            ...request.entries[1],
            amountAtomic: '999',
          },
        ],
      }),
    ).rejects.toThrow();

    const state = await f.snapshot();

    expect(state.available).toBe('0');
    expect(state.custody).toBe('0');

    expect(state.transactions).toHaveLength(0);
    expect(state.postings).toHaveLength(0);
  });

  it('rejects insufficient funds without partial updates', async () => {
    const f = await setup();

    await f.post(f.deposit('1000'));

    const before = await f.snapshot();

    await expect(f.post(f.reserve('1001'))).rejects.toThrow(
      'Insufficient ledger account balance',
    );

    expect(await f.snapshot()).toEqual(before);
  });

  it('returns the same receipt for an identical retry', async () => {
    const f = await setup();

    const request = f.deposit();
    const first = await f.post(request);

    const retry = await f.post({
      ...request,
      entries: [...request.entries].reverse(),
    });

    expect(retry).toEqual({
      transactionId: first.transactionId,
      duplicate: true,
    });

    const state = await f.snapshot();

    expect(state.available).toBe('1000');
    expect(state.transactions).toHaveLength(1);
    expect(state.postings).toHaveLength(2);
  });

  it('rejects an idempotency key reused with a changed amount', async () => {
    const f = await setup();

    await f.post(f.deposit('1000'));

    const before = await f.snapshot();

    await expect(f.post(f.deposit('2000'))).rejects.toThrow();

    expect(await f.snapshot()).toEqual(before);
  });

  it('rejects a duplicate source with a new request key', async () => {
    const f = await setup();

    const request = f.deposit();

    await f.post(request);

    await expect(
      f.post({
        ...request,
        idempotencyKey: 'test:request:duplicate-source',
      }),
    ).rejects.toThrow('Ledger reference conflict');

    expect((await f.snapshot()).transactions).toHaveLength(1);
  });

  it.each(['0', '-1', '01', '1.5', '1e6'])(
    'rejects invalid posting amount %s',
    async (amount) => {
      const f = await setup();

      await expect(f.post(f.deposit(amount))).rejects.toThrow();

      expect((await f.snapshot()).transactions).toHaveLength(0);
    },
  );

  it('rejects duplicate accounts within one transaction', async () => {
    const f = await setup();

    const request = f.deposit();

    await expect(
      f.post({
        ...request,
        entries: [
          request.entries[0],
          {
            ...request.entries[1],
            accountId: f.custody,
          },
        ],
      }),
    ).rejects.toThrow();

    expect((await f.snapshot()).postings).toHaveLength(0);
  });

  it('rejects mixed-asset transactions', async () => {
    const f = await setup();

    const request = f.deposit();

    await expect(
      f.post({
        ...request,
        entries: [
          {
            ...request.entries[0],
            accountId: f.otherAssetAccount,
          },
          request.entries[1],
        ],
      }),
    ).rejects.toThrow();

    expect((await f.snapshot()).transactions).toHaveLength(0);
  });

  it('rejects cross-investor transfers', async () => {
    const f = await setup();

    await f.post(f.deposit());

    const before = await f.snapshot();

    const request = f.reserve();

    await expect(
      f.post({
        ...request,
        entries: [
          request.entries[0],
          {
            ...request.entries[1],
            accountId: f.otherAvailable,
          },
        ],
      }),
    ).rejects.toThrow('Cross-investor transfers');

    expect(await f.snapshot()).toEqual(before);
  });

  it('blocks new transactions for frozen wallets', async () => {
    const f = await setup();

    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.walletId, {
        status: 'frozen',
        frozenAt: Date.now(),
      });
    });

    await expect(f.post(f.deposit())).rejects.toThrow('wallet is not active');

    expect((await f.snapshot()).transactions).toHaveLength(0);
  });

  it('blocks new transactions for disabled assets', async () => {
    const f = await setup();

    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.assetId, {
        status: 'disabled',
      });
    });

    await expect(f.post(f.deposit())).rejects.toThrow('asset is not enabled');
  });

  it('rejects an inconsistent account normal side', async () => {
    const f = await setup();

    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.available, {
        normalSide: 'debit',
      });
    });

    await expect(f.post(f.deposit())).rejects.toThrow('invalid normal side');
  });

  it('preserves exact balances beyond safe Number precision', async () => {
    const f = await setup();

    await f.post(f.deposit('9007199254740993'));

    await f.post(f.deposit('1', 'deposit-2'));

    expect((await f.snapshot()).available).toBe('9007199254740994');
  });

  it('rejects balance overflow', async () => {
    const f = await setup();

    await f.post(f.deposit(MAX_ATOMIC.toString()));

    const before = await f.snapshot();

    await expect(f.post(f.deposit('1', 'deposit-2'))).rejects.toThrow();

    expect(await f.snapshot()).toEqual(before);
  });
});

describe('Ledger transaction reversals', () => {
  it('reverses a reservation without deleting history', async () => {
    const f = await setup();

    await f.post(f.deposit());

    const original = await f.post(f.reserve());

    const reversal = await f.reverse(original.transactionId);

    const state = await f.snapshot();

    expect(state.available).toBe('1000');
    expect(state.reserved).toBe('0');
    expect(state.custody).toBe('1000');

    expect(state.transactions).toHaveLength(3);
    expect(state.postings).toHaveLength(6);

    expect(
      state.transactions.find(
        (transaction) => transaction._id === reversal.transactionId,
      ),
    ).toMatchObject({
      kind: 'reversal',
      reversalOf: original.transactionId,
      totalAtomic: '250',
    });
  });

  it('returns the existing reversal on retry', async () => {
    const f = await setup();

    const original = await f.post(f.deposit());

    const first = await f.reverse(original.transactionId);

    const retry = await f.reverse(original.transactionId);

    expect(retry).toEqual({
      transactionId: first.transactionId,
      duplicate: true,
    });

    const state = await f.snapshot();

    expect(state.available).toBe('0');
    expect(state.custody).toBe('0');
    expect(state.transactions).toHaveLength(2);
  });

  it('prevents reversing an original transaction twice', async () => {
    const f = await setup();

    const original = await f.post(f.deposit());

    await f.reverse(original.transactionId);

    const before = await f.snapshot();

    await expect(
      f.reverse(original.transactionId, 'reversal-2'),
    ).rejects.toThrow('already been reversed');

    expect(await f.snapshot()).toEqual(before);
  });

  it('prevents reversing a reversal', async () => {
    const f = await setup();

    const original = await f.post(f.deposit());

    const reversal = await f.reverse(original.transactionId);

    await expect(
      f.reverse(reversal.transactionId, 'reversal-2'),
    ).rejects.toThrow();
  });

  it('rejects reversals that would cause negative balances', async () => {
    const f = await setup();

    const deposit = await f.post(f.deposit());

    await f.post(f.reserve());

    const before = await f.snapshot();

    await expect(f.reverse(deposit.transactionId)).rejects.toThrow(
      'Insufficient ledger account balance',
    );

    expect(await f.snapshot()).toEqual(before);
  });
});
