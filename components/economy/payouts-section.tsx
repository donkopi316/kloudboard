"use client";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Check, X, DollarSign, Loader2 } from "lucide-react";
import { PayoutLinesTable } from "./payout-lines-table";
import { PayoutLineWithDetails } from "@/lib/types/economy.types";

export type PayoutTabType = "approvals" | "payout_queue" | "history";

interface PayoutsSectionProps {
  payoutLines: PayoutLineWithDetails[];
  selectedIds: string[];
  onSelectChange: (ids: string[]) => void;
  payoutTab: PayoutTabType;
  onPayoutTabChange: (tab: PayoutTabType) => void;
  onApprove: (ids: string[]) => void;
  onDeny: (ids: string[], reason?: string) => void;
  onPayout: (ids: string[]) => void;
  onViewVideo: (videoId: string) => void;
  onEditAmount?: (id: string, amount: number, notes?: string) => void;
  onReopen?: (id: string) => void;
  canApprove: boolean;
  canPayout: boolean;
  actionLoading: boolean;
  pendingApprovalsCount?: number;
  pendingPayoutsCount?: number;
}

export function PayoutsSection({
  payoutLines,
  selectedIds,
  onSelectChange,
  payoutTab,
  onPayoutTabChange,
  onApprove,
  onDeny,
  onPayout,
  onViewVideo,
  onEditAmount,
  onReopen,
  canApprove,
  canPayout,
  actionLoading,
  pendingApprovalsCount = 0,
  pendingPayoutsCount = 0,
}: PayoutsSectionProps) {
  const handleApproveAll = () => {
    const allIds = payoutLines.map(p => p.id);
    if (allIds.length === 0) return;
    if (!confirm(`Approve all ${allIds.length} pending payouts?`)) return;
    onApprove(allIds);
  };

  const handlePayoutAll = () => {
    const allIds = payoutLines.map(p => p.id);
    if (allIds.length === 0) return;
    if (!confirm(`Mark all ${allIds.length} approved payouts as paid?`)) return;
    onPayout(allIds);
  };

  const totalSelected = selectedIds.reduce((sum, id) => {
    const line = payoutLines.find(p => p.id === id);
    return sum + (line?.amount || 0);
  }, 0);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);

  return (
    <div className="p-6 space-y-6">
      {}
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-900">Payouts</h1>
      </div>

      <Tabs value={payoutTab} onValueChange={(v) => onPayoutTabChange(v as PayoutTabType)}>
        <div className="flex items-center justify-between mb-4">
          <TabsList className="h-9">
            <TabsTrigger value="approvals" className="text-sm">
              Pending
              {pendingApprovalsCount > 0 && (
                <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-xs">
                  {pendingApprovalsCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="payout_queue" className="text-sm">
              Ready to Pay
              {pendingPayoutsCount > 0 && (
                <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 text-xs">
                  {pendingPayoutsCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="history" className="text-sm">
              History
            </TabsTrigger>
          </TabsList>

          {}
          <div className="flex items-center gap-2">
            {payoutTab === "approvals" && canApprove && payoutLines.length > 0 && (
              <Button 
                size="sm" 
                variant="outline"
                onClick={handleApproveAll}
                disabled={actionLoading}
              >
                Approve All ({payoutLines.length})
              </Button>
            )}
            {payoutTab === "payout_queue" && canPayout && payoutLines.length > 0 && (
              <Button 
                size="sm" 
                onClick={handlePayoutAll}
                disabled={actionLoading}
              >
                Pay All ({payoutLines.length})
              </Button>
            )}
          </div>
        </div>

        {}
        {selectedIds.length > 0 && (
          <div className="mb-4 py-3 px-4 rounded-lg border border-primary/20 bg-primary/5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <span className="text-sm font-medium">
                  {selectedIds.length} selected
                </span>
                <span className="text-sm text-muted-foreground">
                  Total: {formatCurrency(totalSelected)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {payoutTab === "approvals" && canApprove && (
                  <>
                    <Button 
                      size="sm" 
                      onClick={() => onApprove(selectedIds)} 
                      disabled={actionLoading}
                    >
                      {actionLoading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                      Approve
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="text-destructive hover:bg-destructive/10" 
                      onClick={() => onDeny(selectedIds)} 
                      disabled={actionLoading}
                    >
                      <X className="h-4 w-4 mr-1" />
                      Deny
                    </Button>
                  </>
                )}
                {payoutTab === "payout_queue" && canPayout && (
                  <Button 
                    size="sm" 
                    onClick={() => onPayout(selectedIds)} 
                    disabled={actionLoading}
                  >
                    {actionLoading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <DollarSign className="h-4 w-4 mr-1" />}
                    Mark as Paid
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        <TabsContent value="approvals" className="mt-0">
          <PayoutLinesTable 
            payoutLines={payoutLines} 
            selectedIds={selectedIds} 
            onSelectChange={onSelectChange} 
            onApprove={onApprove} 
            onDeny={onDeny} 
            onPayout={onPayout} 
            onViewVideo={onViewVideo}
            onEditAmount={onEditAmount}
            onReopen={onReopen}
            showActions={true} 
            viewType="approvals" 
            canApprove={canApprove} 
            canPayout={canPayout} 
            loading={actionLoading} 
          />
        </TabsContent>

        <TabsContent value="payout_queue" className="mt-0">
          <PayoutLinesTable 
            payoutLines={payoutLines} 
            selectedIds={selectedIds} 
            onSelectChange={onSelectChange} 
            onApprove={onApprove} 
            onDeny={onDeny} 
            onPayout={onPayout} 
            onViewVideo={onViewVideo}
            onEditAmount={onEditAmount}
            onReopen={onReopen}
            showActions={true} 
            viewType="payout_queue" 
            canApprove={canApprove} 
            canPayout={canPayout} 
            loading={actionLoading} 
          />
        </TabsContent>

        <TabsContent value="history" className="mt-0">
          <PayoutLinesTable 
            payoutLines={payoutLines} 
            selectedIds={[]} 
            onSelectChange={() => {}} 
            onApprove={() => {}} 
            onDeny={() => {}} 
            onPayout={() => {}} 
            onViewVideo={onViewVideo}
            onReopen={onReopen}
            showActions={true} 
            viewType="history" 
            canApprove={false} 
            canPayout={false} 
            loading={false} 
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
