import type { WalletTransaction, WalletSummary } from "@/lib/types/wallet.types";

/** Mock transactions for initial/fallback UI; real data comes from API. */
export const MOCK_WALLET_TRANSACTIONS: WalletTransaction[] = [];

export function computeWalletSummary(transactions: WalletTransaction[]): WalletSummary {
  let total_deposited = 0;
  let total_withdrawn = 0;
  let total_paid_out = 0;

  for (const tx of transactions) {
    switch (tx.type) {
      case "deposit":
        total_deposited += tx.amount;
        break;
      case "withdrawal":
        total_withdrawn += tx.amount;
        break;
      case "payout":
        total_paid_out += tx.amount;
        break;
    }
  }

  const balance = total_deposited - total_withdrawn - total_paid_out;

  return { balance, total_deposited, total_withdrawn, total_paid_out };
}

/** Same as computeWalletSummary; used for "available" balance display. */
export function computeAvailableWalletSummary(transactions: WalletTransaction[]): WalletSummary {
  return computeWalletSummary(transactions);
}
