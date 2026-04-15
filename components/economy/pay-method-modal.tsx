"use client";

import { useState, useEffect } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  CardNumberElement,
  CardExpiryElement,
  CardCvcElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { Wallet, CreditCard, Loader2, Plus, AlertCircle, Landmark, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import { getNestErrorMessage } from "@/lib/nest-error-message";

type PaymentMethod = "wallet" | "card_direct" | "bank_transfer";

interface PayMethodModalProps {
  isOpen: boolean;
  onClose: () => void;
  payoutName: string;
  payoutAmount: number;
  walletBalance: number;
  onSelectWallet: () => void | Promise<void>;
  onSelectCardDirect: (paymentIntentId: string) => void | Promise<void>;
  onAddFunds?: () => void;
  /** Refresh wallet balance after a top-up */
  onRefreshBalance?: () => void | Promise<void>;
  /**
   * Called when payment is initiated so the payout row can show "Pending" until complete:
   * — before wallet pay runs, after card is confirmed with Stripe, or after bank transfer deposit is created.
   */
  onFundingPending?: () => void | Promise<void>;
  /** Opens the bank account linking flow */
  onLinkBankAccount?: () => void;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

const stripePublishableKey =
  (typeof process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY === "string"
    ? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.trim()
    : "") ||
  (typeof process.env.STRIPE_PUBLISHABLE_KEY === "string"
    ? process.env.STRIPE_PUBLISHABLE_KEY.trim()
    : "");
const stripePromise = stripePublishableKey
  ? loadStripe(stripePublishableKey)
  : Promise.resolve(null);

function getFriendlyPaymentErrorMessage(rawMessage: string) {
  const message = rawMessage.toLowerCase();
  if (/no payment method registered|payment method.*registered/.test(message)) {
    return "Please link your app bank account before using bank transfer.";
  }
  if (/dots ach is misconfigured on the server/i.test(message)) {
    return "Bank transfer failed: the server’s Dots settings are wrong (use the Dots app UUID for DOTS_APP_ID and set org API keys). Contact support or pay with card.";
  }
  if (/payment provider \(dots\)|could not complete this deposit|bad gateway/i.test(message)) {
    return "Dots couldn’t complete this deposit (check app bank + org API keys in Dots, or try again later). Use card or wallet if available.";
  }
  if (/invalid uuid|app id used|pk_dev_|pk_live_/.test(message)) {
    return "Bank transfer is not configured correctly yet. Please contact support or try card payment.";
  }
  if (/dots deposit failed/.test(message) && /\(5\d\d\)/.test(message)) {
    return "Bank transfer is temporarily unavailable due to a provider issue. Please try again shortly or use card payment.";
  }
  if (/unknown error occurred/.test(message)) {
    return "Bank transfer could not be processed because the payment provider returned an unknown error. Please try again or use card payment.";
  }
  if (/insufficient wallet balance|insufficient/.test(message)) {
    return "Your wallet balance is too low for this payment.";
  }
  if (/card payment not ready|card field not ready/.test(message)) {
    return "Your card form is still loading. Please wait a moment and try again.";
  }
  if (/payment failed|card_declined|insufficient_funds/.test(message)) {
    return "Your card payment could not be completed. Please check your card details and try again.";
  }
  if (/amount must be a positive number/.test(message)) {
    return "Enter a valid amount greater than zero.";
  }
  if (/failed to fetch|networkerror|network request failed|timeout/.test(message)) {
    return "We could not reach the payment service. Check your connection and try again.";
  }
  if (/unauthorized/.test(message)) {
    return "Your session expired. Please sign in again and retry.";
  }
  return "We could not complete this payment right now. Please try again in a moment.";
}

function PayMethodModalInner({
  isOpen,
  onClose,
  payoutName,
  payoutAmount,
  walletBalance,
  onSelectWallet,
  onSelectCardDirect,
  onAddFunds,
  onRefreshBalance,
  onFundingPending,
  onLinkBankAccount,
}: PayMethodModalProps) {
  const stripe = useStripe();
  const elements = useElements();

  const insufficientBalance = walletBalance < payoutAmount;
  const shortfall = Math.max(0, payoutAmount - walletBalance);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline top-up state (shown when wallet selected but insufficient)
  const [showTopUp, setShowTopUp] = useState(false);
  const [topUpProcessing, setTopUpProcessing] = useState(false);
  const [topUpDone, setTopUpDone] = useState(false);
  const [effectiveBalance, setEffectiveBalance] = useState(walletBalance);

  // Bank transfer state
  const [bankTransferSubmitted, setBankTransferSubmitted] = useState(false);
  const [achStatus, setAchStatus] = useState<boolean | null>(null);

  useEffect(() => {
    setEffectiveBalance(walletBalance);
    setTopUpDone(false);
  }, [walletBalance, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedMethod(null);
      setConfirming(false);
      setError(null);
      setShowTopUp(false);
      setTopUpProcessing(false);
      setTopUpDone(false);
      setBankTransferSubmitted(false);
      return;
    }
    apiFetch("/api/wallet/app-ach-account/status")
      .then((r) => r.json())
      .then((d) => setAchStatus(d?.connected === true))
      .catch(() => setAchStatus(false));
  }, [isOpen]);

  const effectiveInsufficient = effectiveBalance < payoutAmount;

  const handleTopUp = async () => {
    if (!stripe || !elements) {
      setError("Card payment not ready. Please wait a moment and try again.");
      return;
    }

    const cardEl = elements.getElement(CardNumberElement);
    if (!cardEl) {
      setError("Card field not ready. Please try again.");
      return;
    }

    setTopUpProcessing(true);
    setError(null);

    try {
      const topUpAmountCents = Math.ceil(shortfall * 100);
      const res = await apiFetch("/api/wallet/create-card-payment-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: shortfall }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to create payment");

      const { client_secret, payment_intent_id } = json;
      if (!client_secret) throw new Error("Invalid response from server");

      const { error: stripeError } = await stripe.confirmCardPayment(client_secret, {
        payment_method: { card: cardEl },
      });
      if (stripeError) throw new Error(stripeError.message ?? "Payment failed");

      const confirmRes = await apiFetch("/api/wallet/confirm-card-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_intent_id, note: `Top-up for payout to ${payoutName}` }),
      });
      if (!confirmRes.ok) {
        const confirmJson = await confirmRes.json().catch(() => ({}));
        throw new Error(confirmJson.message ?? "Failed to record deposit");
      }

      setEffectiveBalance((prev) => prev + shortfall);
      setTopUpDone(true);
      setShowTopUp(false);
      await onRefreshBalance?.();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Top-up failed";
      setError(getFriendlyPaymentErrorMessage(message));
    } finally {
      setTopUpProcessing(false);
    }
  };

  const handleCardDirectPay = async () => {
    if (!stripe || !elements) {
      setError("Card payment not ready. Please wait a moment and try again.");
      return;
    }

    const cardEl = elements.getElement(CardNumberElement);
    if (!cardEl) {
      setError("Card field not ready. Please try again.");
      return;
    }

    setConfirming(true);
    setError(null);

    try {
      const res = await apiFetch("/api/wallet/create-card-payment-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: payoutAmount }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to create payment");

      const { client_secret, payment_intent_id } = json;
      if (!client_secret) throw new Error("Invalid response from server");

      const { error: stripeError } = await stripe.confirmCardPayment(client_secret, {
        payment_method: { card: cardEl },
      });
      if (stripeError) throw new Error(stripeError.message ?? "Payment failed");

      await onFundingPending?.();
      await Promise.resolve(onSelectCardDirect(payment_intent_id));
      onClose();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Payment failed";
      setError(getFriendlyPaymentErrorMessage(message));
    } finally {
      setConfirming(false);
    }
  };

  const handleBankTransfer = async () => {
    setConfirming(true);
    setError(null);
    try {
      const res = await apiFetch("/api/wallet/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: payoutAmount,
          method: "bank_transfer",
          note: `Bank transfer for payout to ${payoutName}`,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(getNestErrorMessage(json, "Bank transfer failed"));
      }
      setBankTransferSubmitted(true);
      await onFundingPending?.();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Bank transfer failed";
      setError(getFriendlyPaymentErrorMessage(message));
    } finally {
      setConfirming(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedMethod) return;
    setError(null);

    if (selectedMethod === "wallet") {
      if (effectiveInsufficient && !showTopUp) {
        setShowTopUp(true);
        return;
      }
      if (effectiveInsufficient) return;

      setConfirming(true);
      try {
        await onFundingPending?.();
        await Promise.resolve(onSelectWallet());
        onClose();
      } catch (e) {
        const message = e instanceof Error ? e.message : "Payment failed";
        setError(getFriendlyPaymentErrorMessage(message));
      } finally {
        setConfirming(false);
      }
      return;
    }

    if (selectedMethod === "card_direct") {
      await handleCardDirectPay();
      return;
    }

    if (selectedMethod === "bank_transfer") {
      await handleBankTransfer();
    }
  };

  const showCardForm = selectedMethod === "card_direct" || (selectedMethod === "wallet" && showTopUp);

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

        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Confirm payment</h2>
            <p className="text-sm text-gray-500">
              Pay {formatCurrency(payoutAmount)} to {payoutName}
            </p>
          </div>
        </div>

        <div className="px-5 py-4 space-y-3">
          {/* Option 1: Wallet */}
          <label
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
              selectedMethod === "wallet"
                ? "border-gray-900 bg-gray-50"
                : "border-[#E4E7EB] bg-white hover:bg-gray-50/50"
            }`}
            onClick={() => {
              setSelectedMethod("wallet");
              setShowTopUp(false);
              setError(null);
            }}
          >
            <input
              type="radio"
              name="pay-method"
              className="h-4 w-4 shrink-0"
              checked={selectedMethod === "wallet"}
              onChange={() => {
                setSelectedMethod("wallet");
                setShowTopUp(false);
                setError(null);
              }}
            />
            <Wallet className="h-4 w-4 text-gray-500 shrink-0" aria-hidden />
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-sm font-medium text-gray-900">Wallet</span>
              <span className="text-xs text-gray-500">
                Balance: {formatCurrency(effectiveBalance)}
                {effectiveInsufficient && !topUpDone && (
                  <span className="text-amber-600 ml-1">
                    (need {formatCurrency(shortfall)} more)
                  </span>
                )}
                {topUpDone && (
                  <span className="text-emerald-600 ml-1">Top-up complete</span>
                )}
              </span>
            </div>
          </label>

          {/* Inline top-up form for wallet shortfall */}
          {selectedMethod === "wallet" && showTopUp && !topUpDone && (
            <div className="ml-7 pl-3 border-l-2 border-amber-200 space-y-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs text-gray-600">
                  Add {formatCurrency(shortfall)} to your wallet to complete this payment.
                </p>
              </div>
              <CardFields />
              <Button
                type="button"
                size="sm"
                className="w-full bg-gray-900 hover:bg-gray-800 text-white"
                disabled={topUpProcessing || !stripe}
                onClick={handleTopUp}
              >
                {topUpProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add {formatCurrency(shortfall)} to Wallet
              </Button>
            </div>
          )}

          {/* Option 2: Card Direct */}
          <label
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
              selectedMethod === "card_direct"
                ? "border-gray-900 bg-gray-50"
                : "border-[#E4E7EB] bg-white hover:bg-gray-50/50"
            }`}
            onClick={() => {
              setSelectedMethod("card_direct");
              setShowTopUp(false);
              setError(null);
            }}
          >
            <input
              type="radio"
              name="pay-method"
              className="h-4 w-4 shrink-0"
              checked={selectedMethod === "card_direct"}
              onChange={() => {
                setSelectedMethod("card_direct");
                setShowTopUp(false);
                setError(null);
              }}
            />
            <CreditCard className="h-4 w-4 text-gray-500 shrink-0" aria-hidden />
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-sm font-medium text-gray-900">Pay with card</span>
              <span className="text-xs text-gray-500">
                Charge {formatCurrency(payoutAmount)} directly
              </span>
            </div>
          </label>

          {/* Card form for direct payment */}
          {selectedMethod === "card_direct" && (
            <div className="ml-7 pl-3 border-l-2 border-gray-200 space-y-3">
              <CardFields />
            </div>
          )}

          {/* Option 3: Bank Transfer (ACH) */}
          <label
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
              selectedMethod === "bank_transfer"
                ? "border-gray-900 bg-gray-50"
                : "border-[#E4E7EB] bg-white hover:bg-gray-50/50"
            }`}
            onClick={() => {
              setSelectedMethod("bank_transfer");
              setShowTopUp(false);
              setError(null);
            }}
          >
            <input
              type="radio"
              name="pay-method"
              className="h-4 w-4 shrink-0"
              checked={selectedMethod === "bank_transfer"}
              onChange={() => {
                setSelectedMethod("bank_transfer");
                setShowTopUp(false);
                setError(null);
              }}
            />
            <Landmark className="h-4 w-4 text-gray-500 shrink-0" aria-hidden />
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-sm font-medium text-gray-900">Bank transfer</span>
              <span className="text-xs text-gray-500">
                ACH deposit &mdash; takes 1-3 business days
              </span>
            </div>
          </label>

          {selectedMethod === "bank_transfer" && !bankTransferSubmitted && (
            <div className="ml-7 pl-3 border-l-2 border-gray-200 space-y-2">
              {achStatus === false && (
                <div className="space-y-2">
                  <p className="text-xs text-amber-600">
                    No bank account linked. Link your bank account before using bank transfer.
                  </p>
                  {onLinkBankAccount && (
                    <button
                      type="button"
                      onClick={onLinkBankAccount}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-900 hover:text-white hover:border-gray-900 transition-colors"
                    >
                      <Landmark className="h-3 w-3" />
                      Link bank account
                    </button>
                  )}
                </div>
              )}
              {achStatus === true && (
                <p className="text-xs text-gray-500">
                  {formatCurrency(payoutAmount)} will be deposited to your wallet via ACH. Once the transfer completes (1-3 business days), you can execute the payout.
                </p>
              )}
            </div>
          )}

          {selectedMethod === "bank_transfer" && bankTransferSubmitted && (
            <div className="ml-7 pl-3 border-l-2 border-emerald-200 space-y-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-xs text-gray-700">
                  Bank transfer initiated. The deposit will appear in your wallet within 1-3 business days. You can then come back and pay from your wallet.
                </p>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="px-5 pb-1">
            <p className="text-xs text-red-600">{error}</p>
          </div>
        )}

        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={confirming || topUpProcessing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-gray-900 hover:bg-gray-800 text-white"
            disabled={
              confirming ||
              topUpProcessing ||
              !selectedMethod ||
              (selectedMethod === "wallet" && showTopUp && !topUpDone) ||
              (selectedMethod === "bank_transfer" && achStatus === false) ||
              bankTransferSubmitted
            }
            onClick={handleConfirm}
          >
            {confirming && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {bankTransferSubmitted
              ? "Done"
              : selectedMethod === "wallet" && effectiveInsufficient && !showTopUp && !topUpDone
                ? "Top up & Pay"
                : selectedMethod === "bank_transfer"
                  ? `Initiate ${formatCurrency(payoutAmount)} Transfer`
                  : `Pay ${formatCurrency(payoutAmount)}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CardFields() {
  const elementStyle = {
    base: { fontSize: "14px", color: "#111827", "::placeholder": { color: "#9ca3af" } },
    invalid: { color: "#dc2626" },
  };

  return (
    <div className="space-y-2.5">
      <div className="rounded-lg border border-[#E4E7EB] bg-white px-3 py-2">
        <p className="text-[11px] font-medium text-gray-500 mb-1">Card number</p>
        <CardNumberElement options={{ style: elementStyle }} />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-[#E4E7EB] bg-white px-3 py-1.5">
          <p className="text-[11px] font-medium text-gray-500 mb-1">MM / YY</p>
          <CardExpiryElement options={{ style: elementStyle }} />
        </div>
        <div className="rounded-lg border border-[#E4E7EB] bg-white px-3 py-1.5">
          <p className="text-[11px] font-medium text-gray-500 mb-1">CVC</p>
          <CardCvcElement options={{ style: elementStyle }} />
        </div>
      </div>
    </div>
  );
}

export function PayMethodModal(props: PayMethodModalProps) {
  return (
    <Elements stripe={stripePromise}>
      <PayMethodModalInner {...props} />
    </Elements>
  );
}
