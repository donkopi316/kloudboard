
"use client";

import { PayoutLinesTable } from "./payout-lines-table";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { FreelancerWalletSummary, PayoutLineWithDetails } from "@/lib/types/economy.types";
import { formatCurrency } from "@/lib/economy/wage-calculator";

interface WalletSectionProps {
  wallet: FreelancerWalletSummary | null;
  payoutLines: PayoutLineWithDetails[];
  onViewVideo: (videoId: string) => void;
}

export function WalletSection({ wallet, payoutLines, onViewVideo }: WalletSectionProps) {
  const pendingAmount = (wallet?.pending_approval || 0) + (wallet?.approved_awaiting_payout || 0);

  return (
    <div className="p-6 space-y-6">
      {}
      <h1 className="text-lg font-semibold text-gray-900">My Wallet</h1>

      <StatGrid columns={2}>
        <StatCard label="Earned this month" value={formatCurrency(wallet?.earned_this_month || 0, wallet?.currency)} />
        <StatCard label="Pending payout" value={formatCurrency(pendingAmount, wallet?.currency)} />
      </StatGrid>

      {}
      {payoutLines.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-xl">
          <p className="text-gray-500">No payment history yet</p>
        </div>
      ) : (
        <div className="bg-gray-50 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200">
            <h2 className="text-sm font-medium text-gray-700">Payment History</h2>
          </div>
          <PayoutLinesTable 
            payoutLines={payoutLines} 
            selectedIds={[]} 
            onSelectChange={() => {}} 
            onApprove={() => {}} 
            onDeny={() => {}} 
            onPayout={() => {}} 
            onViewVideo={onViewVideo} 
            showActions={false} 
            viewType="history" 
          />
        </div>
      )}
    </div>
  );
}
