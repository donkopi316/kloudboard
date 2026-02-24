import type { WalletTransaction, WalletSummary } from "@/lib/types/wallet.types";

export const MOCK_WALLET_TRANSACTIONS: WalletTransaction[] = [
  // {
  //   id: "wt-1",
  //   type: "deposit",
  //   amount: 5000,
  //   description: "Initial deposit via Bank Transfer",
  //   date: "2025-10-01T10:00:00Z",
  //   balance_after: 5000,
  // },
  // {
  //   id: "wt-2",
  //   type: "payout",
  //   amount: 450,
  //   description: "Payout to Alex Johnson",
  //   date: "2025-10-15T14:30:00Z", 
  //   balance_after: 4550,
  //   payout_id: "p-ext-1",
  //   freelancer_name: "Alex Johnson",
  // },
  // {
  //   id: "wt-3",
  //   type: "deposit",
  //   amount: 3000,
  //   description: "Deposit via Card",
  //   date: "2025-11-01T09:00:00Z",
  //   balance_after: 7550,
  // },
  // {
  //   id: "wt-4",
  //   type: "payout",
  //   amount: 800,
  //   description: "Payout to Mike Rivera",
  //   date: "2025-11-10T11:00:00Z",
  //   balance_after: 6750,
  //   payout_id: "p-ext-2",
  //   freelancer_name: "Mike Rivera",
  // },
  // {
  //   id: "wt-5",
  //   type: "payout",
  //   amount: 320,
  //   description: "Payout to Sara Chen",
  //   date: "2025-11-20T16:00:00Z",
  //   balance_after: 6430,
  //   payout_id: "p-ext-3",
  //   freelancer_name: "Sara Chen",
  // },
  // {
  //   id: "wt-6",
  //   type: "withdrawal",
  //   amount: 1000,
  //   description: "Withdrawal to bank account",
  //   date: "2025-12-01T10:00:00Z",
  //   balance_after: 5430,
  // },
  // {
  //   id: "wt-7",
  //   type: "deposit",
  //   amount: 2000,
  //   description: "Deposit via Bank Transfer",
  //   date: "2025-12-15T09:30:00Z",
  //   balance_after: 7430,
  // },
  // {
  //   id: "wt-8",
  //   type: "payout",
  //   amount: 275,
  //   description: "Payout to Emma Wilson",
  //   date: "2026-01-05T13:00:00Z",
  //   balance_after: 7155,
  //   payout_id: "p-ext-4",
  //   freelancer_name: "Emma Wilson",
  // },
  // {
  //   id: "wt-9",
  //   type: "payout",
  //   amount: 600,
  //   description: "Payout to James Park",
  //   date: "2026-01-20T15:45:00Z",
  //   balance_after: 6555,
  //   payout_id: "p-ext-5",
  //   freelancer_name: "James Park",
  // },
  // {
  //   id: "wt-10",
  //   type: "deposit",
  //   amount: 1500,
  //   description: "Deposit via Card",
  //   date: "2026-02-01T08:00:00Z",
  //   balance_after: 8055,
  // },
];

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

/**
 * Available balance using same rules as backend (WalletService.getBalance):
 * - Deposits: only status === 'completed'
 * - Withdrawals: only status === 'completed' || status === 'pending'
 * - Payouts: all count
 * When status is missing (e.g. mock data), treat as completed so amounts are included.
 * Also returns balance_pending: sum of deposit amounts with status === 'pending'.
 */
export function computeAvailableWalletSummary(transactions: WalletTransaction[]): WalletSummary {
  let total_deposited = 0;
  let total_withdrawn = 0;
  let total_paid_out = 0;
  let balance_pending = 0;

  for (const tx of transactions) {
    const s = typeof tx.status === "string" ? tx.status.toLowerCase() : "";
    switch (tx.type) {
      case "deposit":
        if (!s || s === "completed") total_deposited += tx.amount;
        else if (s === "pending") balance_pending += tx.amount;
        break;
      case "withdrawal":
        if (!s || s === "completed" || s === "pending") total_withdrawn += tx.amount;
        break;
      case "payout":
        total_paid_out += tx.amount;
        break;
    }
  }

  const balance = total_deposited - total_withdrawn - total_paid_out;

  return { balance, total_deposited, total_withdrawn, total_paid_out, balance_pending };
}

export const MOCK_WALLET_SUMMARY = computeWalletSummary(MOCK_WALLET_TRANSACTIONS);
