"use client";

import { Wallet, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

interface PayMethodModalProps {
  isOpen: boolean;
  onClose: () => void;
  payoutName: string;
  payoutAmount: number;
  walletBalance: number;
  onSelectWallet: () => void;
  onSelectStripe: () => void;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function PayMethodModal({
  isOpen,
  onClose,
  payoutName,
  payoutAmount,
  walletBalance,
  onSelectWallet,
  onSelectStripe,
}: PayMethodModalProps) {
  const insufficientBalance = walletBalance < payoutAmount;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Choose Payment Method</DialogTitle>
        <DialogDescription className="sr-only">
          Select how to pay {payoutName}.
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Payment Method</h2>
            <p className="text-sm text-gray-500">
              {formatCurrency(payoutAmount)} to {payoutName}
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4">
          <div className="grid grid-cols-2 gap-3">
            {/* Wallet option */}
            <button
              onClick={() => {
                if (!insufficientBalance) {
                  onSelectWallet();
                  onClose();
                }
              }}
              disabled={insufficientBalance}
              className={`flex flex-col items-center justify-center gap-2 h-28 rounded-xl border transition-colors ${
                insufficientBalance
                  ? "border-[#E4E7EB] bg-gray-50 opacity-50 cursor-not-allowed"
                  : "border-[#E4E7EB] bg-white hover:bg-[#ebebf0] cursor-pointer"
              }`}
            >
              <Wallet className="h-6 w-6 text-gray-600" />
              <span className="text-sm font-medium text-gray-700">Pay from Wallet</span>
              <span className={`text-xs ${insufficientBalance ? "text-red-500" : "text-gray-400"}`}>
                {insufficientBalance ? "Insufficient funds" : `Balance: ${formatCurrency(walletBalance)}`}
              </span>
            </button>

            {/* Stripe option */}
            <button
              onClick={() => {
                onSelectStripe();
                onClose();
              }}
              className="flex flex-col items-center justify-center gap-2 h-28 rounded-xl border border-[#E4E7EB] bg-white hover:bg-[#ebebf0] transition-colors cursor-pointer"
            >
              <CreditCard className="h-6 w-6 text-gray-600" />
              <span className="text-sm font-medium text-gray-700">Pay via Stripe</span>
              <span className="text-xs text-gray-400">Credit card or bank</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
