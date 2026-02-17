export type WalletTransactionType = "deposit" | "withdrawal" | "payout";

export interface WalletTransaction {
  id: string;
  type: WalletTransactionType;
  amount: number;
  description: string;
  date: string;
  balance_after: number;
  payout_id?: string;
  freelancer_name?: string;
}

export interface WalletSummary {
  balance: number;
  total_deposited: number;
  total_withdrawn: number;
  total_paid_out: number;
}
