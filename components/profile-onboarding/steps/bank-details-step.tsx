"use client";

import { Landmark, Mail, Phone, DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import type { ProfileStepProps } from "../types";
import type { PayoutMethod, PayoutDetails } from "../types";

const ALL_PAYOUT_METHODS: {
  id: PayoutMethod;
  label: string;
  icon: React.ElementType;
}[] = [
  { id: "ach", label: "Bank Transfer", icon: Landmark },
  { id: "paypal", label: "PayPal", icon: Mail },
  { id: "venmo", label: "Venmo", icon: Phone },
  { id: "cashapp", label: "Cash App", icon: DollarSign },
];

/** Cash App whitelabel is US-only. Pass countryCode "US" to show it. */
export function BankDetailsStep({
  formData,
  updateField,
  countryCode,
}: ProfileStepProps & { countryCode?: string }) {
  const selected = formData.payoutMethod;
  const details = formData.payoutDetails;
  const payoutMethods = countryCode === "US"
    ? ALL_PAYOUT_METHODS
    : ALL_PAYOUT_METHODS.filter((m) => m.id !== "cashapp");

  const updateDetail = (key: keyof PayoutDetails, value: string) => {
    updateField("payoutDetails", { ...details, [key]: value });
  };

  const selectMethod = (method: PayoutMethod) => {
    if (selected === method) {
      updateField("payoutMethod", null);
      updateField("payoutDetails", {});
    } else {
      updateField("payoutMethod", method);
      updateField("payoutDetails", {});
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">
          Payout method
        </label>
        <div className="grid grid-cols-2 gap-2">
          {payoutMethods.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => selectMethod(id)}
              className={cn(
                "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                selected === id
                  ? "border-gray-900 bg-gray-50"
                  : "border-[#E4E7EB] bg-white hover:border-gray-300",
              )}
            >
              <div
                className={cn(
                  "h-8 w-8 rounded-full flex items-center justify-center shrink-0",
                  selected === id ? "bg-gray-900" : "bg-gray-100",
                )}
              >
                <Icon
                  className={cn(
                    "h-3.5 w-3.5",
                    selected === id ? "text-white" : "text-gray-500",
                  )}
                />
              </div>
              <span
                className={cn(
                  "text-sm font-medium",
                  selected === id ? "text-gray-900" : "text-gray-600",
                )}
              >
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {selected === "ach" && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="accountHolderName"
              className="text-xs font-medium text-gray-500"
            >
              Account holder name
            </label>
            <Input
              id="accountHolderName"
              placeholder="Full name on account"
              value={details.accountHolderName || ""}
              onChange={(e) => updateDetail("accountHolderName", e.target.value)}
              autoFocus
              className="h-10 text-sm border-[#E4E7EB] rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="routingNumber"
              className="text-xs font-medium text-gray-500"
            >
              Routing number
            </label>
            <Input
              id="routingNumber"
              placeholder="9-digit routing number"
              value={details.routingNumber || ""}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 9);
                updateDetail("routingNumber", v);
              }}
              inputMode="numeric"
              maxLength={9}
              className="h-10 text-sm border-[#E4E7EB] rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="accountNumber"
              className="text-xs font-medium text-gray-500"
            >
              Account number
            </label>
            <Input
              id="accountNumber"
              placeholder="Account number"
              value={details.accountNumber || ""}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "");
                updateDetail("accountNumber", v);
              }}
              inputMode="numeric"
              className="h-10 text-sm border-[#E4E7EB] rounded-lg"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="confirmAccountNumber"
              className="text-xs font-medium text-gray-500"
            >
              Confirm account number
            </label>
            <Input
              id="confirmAccountNumber"
              placeholder="Re-enter account number"
              value={details.confirmAccountNumber || ""}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "");
                updateDetail("confirmAccountNumber", v);
              }}
              inputMode="numeric"
              className="h-10 text-sm border-[#E4E7EB] rounded-lg"
            />
            {details.confirmAccountNumber &&
              details.accountNumber !== details.confirmAccountNumber && (
                <p className="text-xs text-red-500">
                  Account numbers do not match
                </p>
              )}
          </div>
        </div>
      )}

      {selected === "paypal" && (
        <div className="space-y-1.5">
          <label
            htmlFor="paypalEmail"
            className="text-xs font-medium text-gray-500"
          >
            PayPal email
          </label>
          <Input
            id="paypalEmail"
            type="email"
            placeholder="your@email.com"
            value={details.paypalEmail || ""}
            onChange={(e) => updateDetail("paypalEmail", e.target.value)}
            autoFocus
            className="h-10 text-sm border-[#E4E7EB] rounded-lg"
          />
        </div>
      )}

      {selected === "venmo" && (
        <div className="space-y-1.5">
          <label
            htmlFor="venmoPhone"
            className="text-xs font-medium text-gray-500"
          >
            Phone number
          </label>
          <Input
            id="venmoPhone"
            type="tel"
            placeholder="(555) 123-4567"
            value={details.venmoPhone || ""}
            onChange={(e) => updateDetail("venmoPhone", e.target.value)}
            autoFocus
            className="h-10 text-sm border-[#E4E7EB] rounded-lg"
          />
        </div>
      )}

      {selected === "cashapp" && (
        <div className="space-y-1.5">
          <label
            htmlFor="cashTag"
            className="text-xs font-medium text-gray-500"
          >
            $Cashtag
          </label>
          <Input
            id="cashTag"
            placeholder="$yourname"
            value={details.cashTag || ""}
            onChange={(e) => {
              let v = e.target.value;
              if (v && !v.startsWith("$")) v = "$" + v;
              updateDetail("cashTag", v);
            }}
            autoFocus
            className="h-10 text-sm border-[#E4E7EB] rounded-lg"
          />
        </div>
      )}

      {!selected && (
        <p className="text-xs text-gray-400 text-center">
          Select a payout method above, or skip to add one later.
        </p>
      )}
    </div>
  );
}
