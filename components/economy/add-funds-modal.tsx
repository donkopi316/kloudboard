"use client";

import { useState, useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  CardNumberElement,
  CardExpiryElement,
  CardCvcElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { Loader2, Wallet, Plus, Landmark, Trash2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { AddCardModal } from "./add-card-modal";
import { apiFetch } from "@/lib/api-client";

const formSchema = z.object({
  amount: z
    .string()
    .min(1, "Amount is required")
    .refine((v) => !isNaN(Number(v)) && Number(v) > 0, "Must be a positive number"),
  method: z.enum(["bank_transfer", "card"], {
    required_error: "Select a deposit method",
  }),
  note: z.string().optional(),
});

export type AddFundsFormData = z.infer<typeof formSchema>;

export interface FundingSource {
  id: string;
  type: string;
  display_name: string | null;
  last4: string | null;
}

export interface CardDepositTransaction {
  id: string;
  amount: number;
  amount_cents: number;
  method: string;
  note: string | null;
  status: string;
  created_at: string;
}

interface AddFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: AddFundsFormData) => void | Promise<void>;
  /** Called when a card deposit succeeds (Stripe flow). Use to toast, close modal, refresh transactions. */
  onCardDepositSuccess?: (transaction: CardDepositTransaction) => void;
  fundingSources?: FundingSource[];
  onRefreshFundingSources?: () => void;
  /** Remove a funding source (card or bank) by id. Called after successful delete; caller should refresh list. */
  onRemoveFundingSource?: (id: string) => Promise<void>;
  /** Opens the "Link app bank account" flow (for bank transfer). When set, bank transfer uses app's single linked account. */
  onOpenLinkAppAch?: () => void;
  /** Whether the app's bank account is clearly connected (for status messaging). */
  appBankConnected?: boolean | null;
  /** When the modal opens, prefill the amount field (e.g. wallet shortfall from a payout flow). */
  initialAmount?: string;
  /** When provided, shows a back arrow in the header instead of the wallet icon. */
  onBack?: () => void;
}

const stripePublishableKey =
  (typeof process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY === "string"
    ? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.trim()
    : "") ||
  (typeof process.env.STRIPE_PUBLISHABLE_KEY === "string"
    ? process.env.STRIPE_PUBLISHABLE_KEY.trim()
    : "");
const stripePromise = stripePublishableKey ? loadStripe(stripePublishableKey) : Promise.resolve(null);

function getFriendlyAddFundsErrorMessage(rawMessage: string) {
  const message = rawMessage.toLowerCase();
  if (/no payment method registered|payment method.*registered/.test(message)) {
    return "Please link your app bank account before adding funds.";
  }
  if (/amount must be a positive number/.test(message)) {
    return "Enter a valid amount greater than zero.";
  }
  if (/card field not ready|card payment not ready/.test(message)) {
    return "Your card form is still loading. Please wait a moment and try again.";
  }
  if (/payment failed|confirm/.test(message)) {
    return "Your card payment could not be completed. Please check your card details and try again.";
  }
  if (/unauthorized/.test(message)) {
    return "Your session expired. Please sign in again and retry.";
  }
  return "We could not add funds right now. Please try again in a moment.";
}

function AddFundsFormBody(props: AddFundsModalProps) {
  const {
    isOpen,
    initialAmount,
    onSubmit,
    onCardDepositSuccess,
    fundingSources = [],
    onRefreshFundingSources,
    onRemoveFundingSource,
    onOpenLinkAppAch,
    appBankConnected,
    onClose,
  } = props;
  const stripe = useStripe();
  const elements = useElements();
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [cardBrand, setCardBrand] = useState<string | null>(null);
  const form = useForm<AddFundsFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: { amount: "", method: "bank_transfer", note: "" },
  });

  useEffect(() => {
    if (!isOpen) {
      form.reset({ amount: "", method: "bank_transfer", note: "" });
      return;
    }
    if (initialAmount != null && initialAmount !== "") {
      form.setValue("amount", initialAmount);
    }
  }, [isOpen, initialAmount, form]);

  const method = form.watch("method");
  const cardSources = fundingSources.filter((s) => s.type === "card");
  const loading = form.formState.isSubmitting;
  const stripeReady = method !== "card" || (stripe && elements);

  const handleSubmit = async (data: AddFundsFormData) => {
    // Always use the Stripe + backend flow for card deposits when Stripe is ready,
    // regardless of whether onCardDepositSuccess is provided.
    if (data.method === "card" && stripe && elements) {
      const amount = Number(data.amount);
      if (!(amount > 0)) return;
      try {
        const res = await apiFetch("/api/wallet/create-card-payment-intent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to create payment");
        const { client_secret, payment_intent_id } = json;
        if (!client_secret || !payment_intent_id) throw new Error("Invalid response from server");
        const cardEl = elements.getElement(CardNumberElement);
        if (!cardEl) throw new Error("Card field not ready. Please try again.");
        const { error } = await stripe.confirmCardPayment(client_secret, {
          payment_method: { card: cardEl },
        });
        if (error) throw new Error(error.message ?? "Payment failed");
        const confirmRes = await apiFetch("/api/wallet/confirm-card-deposit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payment_intent_id,
            note: data.note?.trim() || undefined,
          }),
        });
        const confirmJson = await confirmRes.json().catch(() => ({}));
        if (!confirmRes.ok) throw new Error(confirmJson.message ?? confirmJson.error ?? "Failed to record deposit");

        const transaction = confirmJson.transaction as CardDepositTransaction | undefined;
        if (transaction && onCardDepositSuccess) {
          // Wallet page: delegate to parent so it can toast, close modal, and refresh.
          onCardDepositSuccess(transaction);
        } else if (!onCardDepositSuccess) {
          // Payouts page (or other callers without onCardDepositSuccess):
          // call onSubmit so the caller can update any local wallet state / toast.
          await Promise.resolve(onSubmit(data));
        }
        form.reset();
        onClose();
      } catch (e) {
        const message = e instanceof Error ? e.message : "Card payment failed";
        form.setError("root", { message: getFriendlyAddFundsErrorMessage(message) });
      }
      return;
    }
    try {
      await onSubmit(data);
      form.reset();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Deposit failed";
      form.setError("root", { message: getFriendlyAddFundsErrorMessage(message) });
    }
  };

  return (
    <>
      <form onSubmit={form.handleSubmit(handleSubmit)}>
        <div className="px-5 py-4 space-y-4">
          <Controller
            name="amount"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                  Amount (USD)
                </FieldLabel>
                <Input
                  {...field}
                  id={field.name}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  aria-invalid={fieldState.invalid}
                  autoFocus
                />
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          <Controller
            name="method"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                  Deposit Method
                </FieldLabel>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => field.onChange("bank_transfer")}
                    className={`h-10 rounded-lg border text-sm font-medium transition-colors ${field.value === "bank_transfer"
                      ? "border-gray-900 bg-gray-900 text-white"
                      : "border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                  >
                    Bank Transfer
                  </button>
                  <button
                    type="button"
                    onClick={() => field.onChange("card")}
                    className={`h-10 rounded-lg border text-sm font-medium transition-colors ${field.value === "card"
                      ? "border-gray-900 bg-gray-900 text-white"
                      : "border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                  >
                    Card
                  </button>
                </div>
                {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
              </Field>
            )}
          />

          {/* Payment method: app bank (bank transfer) or cards */}
          <Field>
            <FieldLabel className="text-xs text-muted-foreground">Payment method</FieldLabel>
            {method === "bank_transfer" ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-[#E4E7EB] bg-gray-50/50 px-3 py-3 flex items-start gap-3">
                  <div className="h-8 w-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                    <Landmark className="h-4 w-4 text-amber-700" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900">Bank transfer</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Bank transfer uses your app&apos;s bank account once it&apos;s linked.
                      {onOpenLinkAppAch
                        ? " Use the link or button below to connect before sending deposits."
                        : ""}
                    </p>
                    {appBankConnected ? (
                      <p className="mt-2 text-xs font-semibold text-emerald-600">
                        Connected successfully
                      </p>
                    ) : onOpenLinkAppAch ? (
                      <button
                        type="button"
                        onClick={() => onOpenLinkAppAch()}
                        className="mt-2 text-xs font-semibold text-amber-700 hover:text-amber-900 underline underline-offset-2 text-left cursor-pointer"
                      >
                        Link your bank account
                      </button>
                    ) : (
                      <p className="mt-2 text-xs text-amber-700">
                        Link a bank account from the main wallet page to use bank transfer here.
                      </p>
                    )}
                  </div>
                </div>
                {onOpenLinkAppAch && !appBankConnected && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full border-[#E4E7EB] text-gray-600 hover:bg-gray-50"
                    onClick={() => onOpenLinkAppAch()}
                  >
                    <Landmark className="h-3.5 w-3.5 mr-1.5" />
                    Link your bank account
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {!stripePromise ? (
                  <p className="text-sm text-amber-700">
                    Card payments are not configured (missing NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).
                  </p>
                ) : (
                  <>
                    {/* Card number full-width */}
                    <div className="rounded-lg border border-[#E4E7EB] bg-white px-3 py-2.5">
                      <div className="flex items-center justify-between mb-1">
                        <FieldLabel className="text-[11px] font-medium text-gray-500">
                          Card number
                        </FieldLabel>
                        {cardBrand && cardBrand !== "unknown" && (
                          <span
                            className={
                              "ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium " +
                              (
                                {
                                  visa: "bg-[#F3F4FF] text-[#1A1F71]", // Visa blue
                                  mastercard: "bg-[#FFF4E6] text-[#FF5F00]", // Mastercard orange
                                  amex: "bg-[#E0F7FF] text-[#0072CE]", // Amex blue
                                  diners: "bg-[#E0F7FF] text-[#006BA6]",
                                  discover: "bg-[#FFF5E6] text-[#FF6000]",
                                  jcb: "bg-[#E6F7F0] text-[#007848]",
                                  unionpay: "bg-[#E5F6FF] text-[#005A9C]",
                                } as Record<string, string>
                              )[cardBrand] || "bg-gray-100 text-gray-700"
                            }
                          >
                            {{
                              visa: "Visa",
                              mastercard: "Mastercard",
                              amex: "Amex",
                              diners: "Diners Club",
                              discover: "Discover",
                              jcb: "JCB",
                              unionpay: "UnionPay",
                            }[cardBrand] ?? cardBrand.toUpperCase()}
                          </span>
                        )}
                      </div>
                      <CardNumberElement
                        onChange={(event) => {
                          const brand = event.brand ?? "unknown";
                          setCardBrand(brand === "unknown" ? null : brand);
                        }}
                        options={{
                          style: {
                            base: { fontSize: "14px", color: "#111827" },
                            invalid: { color: "#dc2626" },
                          },
                        }}
                      />
                    </div>

                    {/* Expiry / CVC / ZIP */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-lg border border-[#E4E7EB] bg-white px-3 py-1.5">
                        <FieldLabel className="block text-[11px] font-medium text-gray-500 mb-1">
                          MM / YY
                        </FieldLabel>
                        <CardExpiryElement
                          options={{
                            style: {
                              base: { fontSize: "14px", color: "#111827" },
                              invalid: { color: "#dc2626" },
                            },
                          }}
                        />
                      </div>

                      <div className="rounded-lg border border-[#E4E7EB] bg-white px-3 py-1.5">
                        <FieldLabel className="block text-[11px] font-medium text-gray-500 mb-1">
                          CVC
                        </FieldLabel>
                        <CardCvcElement
                          options={{
                            style: {
                              base: { fontSize: "14px", color: "#111827" },
                              invalid: { color: "#dc2626" },
                            },
                          }}
                        />
                      </div>

                      <div className="rounded-lg border border-[#E4E7EB] bg-white px-3 py-1.5">
                        <FieldLabel className="block text-[11px] font-medium text-gray-500 mb-1">
                          ZIP
                        </FieldLabel>
                        <Input
                          placeholder="12345"
                          className="h-6 text-[13px]"
                        // You can wire this up to billing_details.address.postal_code if needed.
                        />
                      </div>
                    </div>
                  </>
                )}

                {cardSources.length > 0 && (
                  <div className="rounded-lg border border-[#E4E7EB] divide-y divide-[#E4E7EB]">
                    {cardSources.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-sm text-gray-700"
                      >
                        <span className="min-w-0 truncate">
                          {s.display_name || `Card ••••${s.last4 || "****"}`}
                        </span>
                        {onRemoveFundingSource && (
                          <button
                            type="button"
                            aria-label={`Remove ${s.display_name || "card"}`}
                            className="shrink-0 p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                            disabled={removingId === s.id}
                            onClick={async () => {
                              setRemovingId(s.id);
                              try {
                                await onRemoveFundingSource(s.id);
                                onRefreshFundingSources?.();
                              } finally {
                                setRemovingId(null);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Field>

          <Controller
            name="note"
            control={form.control}
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                  Note (optional)
                </FieldLabel>
                <Input {...field} id={field.name} placeholder="Add a note..." />
              </Field>
            )}
          />
        </div>

        <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 space-y-2">
          {form.formState.errors.root && (
            <p className="text-xs text-red-600">{form.formState.errors.root.message}</p>
          )}
          {method === "bank_transfer" && !appBankConnected && (
            <p className="text-xs text-amber-700">
              {onOpenLinkAppAch
                ? "Link your bank account above to add funds via bank transfer."
                : "Open the wallet under Dashboard to link a bank account for transfers."}
            </p>
          )}
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" className="border-[#E4E7EB] text-gray-600 hover:bg-gray-100" onClick={() => { form.reset(); onClose(); }}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-gray-900 text-white hover:bg-gray-800"
              disabled={loading || (method === "bank_transfer" && !appBankConnected) || (method === "card" && !stripeReady)}
            >
              Add Funds
            </Button>
          </div>
        </div>
      </form>
      <AddCardModal
        isOpen={addCardOpen}
        onClose={() => setAddCardOpen(false)}
        onSuccess={() => onRefreshFundingSources?.()}
      />
    </>
  );
}

export function AddFundsModal({
  isOpen,
  onClose,
  onSubmit,
  onCardDepositSuccess,
  fundingSources = [],
  onRefreshFundingSources,
  onRemoveFundingSource,
  onOpenLinkAppAch,
  appBankConnected,
  initialAmount,
  onBack,
}: AddFundsModalProps) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Add Funds</DialogTitle>
        <DialogDescription className="sr-only">Deposit money into your wallet.</DialogDescription>
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0 hover:bg-gray-200 transition-colors"
            >
              <ArrowLeft className="h-4 w-4 text-gray-500" />
            </button>
          ) : (
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <Wallet className="h-4 w-4 text-gray-500" />
            </div>
          )}
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Add Funds</h2>
            <p className="text-sm text-gray-500">Deposit money into your wallet</p>
          </div>
        </div>
        <Elements stripe={stripePromise}>
          <AddFundsFormBody
            isOpen={isOpen}
            initialAmount={initialAmount}
            onClose={onClose}
            onSubmit={onSubmit}
            onCardDepositSuccess={onCardDepositSuccess}
            fundingSources={fundingSources}
            onRefreshFundingSources={onRefreshFundingSources}
            onRemoveFundingSource={onRemoveFundingSource}
            onOpenLinkAppAch={onOpenLinkAppAch}
            appBankConnected={appBankConnected}
          />
        </Elements>
      </DialogContent>
    </Dialog>
  );
}