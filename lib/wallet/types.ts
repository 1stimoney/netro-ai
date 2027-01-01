import type { FunctionReturnType } from 'convex/server';
import type { api } from '../../convex/_generated/api';

export type WalletSummaryData = NonNullable<
  FunctionReturnType<typeof api.wallet.provisioning.current>
>;

export type WalletBalances = NonNullable<WalletSummaryData['balances']>;

export type WalletAsset = NonNullable<WalletSummaryData['asset']>;
