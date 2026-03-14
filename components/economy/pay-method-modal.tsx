"use client";

import { useState } from "react";
import { Wallet, CreditCard, Loader2 } from "lucide-react";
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
  onSelectWallet: () => void | Promise<void>;
  onSelectStripe: () => void | Promise<void>;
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
  const [selectedMethod, setSelectedMethod] = useState<"wallet" | "stripe" | null>(null);
  const [confirming, setConfirming] = useState(false);

  const handleConfirm = async () => {
    if (!selectedMethod) return;
    if (selectedMethod === "wallet" && insufficientBalance) return;
    setConfirming(true);
    try {
      if (selectedMethod === "wallet") {
        await Promise.resolve(onSelectWallet());
      } else {
        await Promise.resolve(onSelectStripe());
      }
      onClose();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setConfirming(false);
          onClose();
        }
      }}
    >
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Confirm payment</DialogTitle>
        <DialogDescription className="sr-only">
          Confirm how you want to pay {payoutName}.
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Confirm payment</h2>
            <p className="text-sm text-gray-500">
              Pay {formatCurrency(payoutAmount)} to {payoutName}? This will initiate the transfer.
            </p>
          </div>
        </div>

        {/* Content */}
        <div className="px-5 py-4 space-y-4">
          <div className="space-y-3">
            <label
              className={`flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer ${
                selectedMethod === "wallet" ? "border-gray-900 bg-gray-50" : "border-[#E4E7EB] bg-white"
              } ${insufficientBalance ? "opacity-60 cursor-not-allowed" : ""}`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="payment-method"
                  className="h-4 w-4"
                  checked={selectedMethod === "wallet"}
                  disabled={insufficientBalance}
                  onChange={() => setSelectedMethod("wallet")}
                />
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-gray-900">Wallet</span>
                  <span className="text-xs text-gray-500">
                    {insufficientBalance
                      ? "Insufficient funds"
                      : `Balance: ${formatCurrency(walletBalance)}`}
                  </span>
                </div>
              </div>
            </label>

            <label
              className={`flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer ${
                selectedMethod === "stripe" ? "border-gray-900 bg-gray-50" : "border-[#E4E7EB] bg-white"
              }`}
            >
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name="payment-method"
                  className="h-4 w-4"
                  checked={selectedMethod === "stripe"}
                  onChange={() => setSelectedMethod("stripe")}
                />
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-gray-900">Bank transfer</span>
                  <span className="text-xs text-gray-500">Credit card or bank</span>
                </div>
              </div>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={confirming}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-gray-900 hover:bg-gray-800 text-white"
            disabled={
              confirming ||
              !selectedMethod ||
              (selectedMethod === "wallet" && insufficientBalance)
            }
            onClick={handleConfirm}
          >
            {confirming && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Confirm
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
