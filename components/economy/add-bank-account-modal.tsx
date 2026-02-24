"use client";

import { useState } from "react";
import { Loader2, Landmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";

interface AddBankAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddBankAccountModal({ isOpen, onClose, onSuccess }: AddBankAccountModalProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [routingNumber, setRoutingNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountType, setAccountType] = useState<"checking" | "savings">("checking");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const routing = routingNumber.replace(/\D/g, "");
    const account = accountNumber.replace(/\D/g, "");
    if (routing.length !== 9) {
      setError("Routing number must be 9 digits");
      return;
    }
    if (account.length < 4) {
      setError("Account number is required");
      return;
    }
    if (!accountHolderName.trim()) {
      setError("Account holder name is required");
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch("/api/wallet/funding-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "bank",
          account_holder_name: accountHolderName.trim(),
          routing_number: routing,
          account_number: account,
          account_type: accountType,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to add bank account");
      toast({ title: "Bank account added", description: "You can use it to add funds." });
      setAccountHolderName("");
      setRoutingNumber("");
      setAccountNumber("");
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to add bank account";
      setError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Add bank account</DialogTitle>
        <DialogDescription className="sr-only">Register a bank account for deposits.</DialogDescription>
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Landmark className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Add bank account</h2>
            <p className="text-sm text-gray-500">Use this account to add funds via bank transfer</p>
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-4">
            <Field data-invalid={!!error}>
              <FieldLabel className="text-xs text-muted-foreground">Account holder name</FieldLabel>
              <Input
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="Full name on account"
                className="h-10"
              />
            </Field>
            <Field>
              <FieldLabel className="text-xs text-muted-foreground">Routing number</FieldLabel>
              <Input
                value={routingNumber}
                onChange={(e) => setRoutingNumber(e.target.value.replace(/\D/g, "").slice(0, 9))}
                placeholder="9-digit routing number"
                className="h-10"
                maxLength={9}
              />
            </Field>
            <Field>
              <FieldLabel className="text-xs text-muted-foreground">Account number</FieldLabel>
              <Input
                type="password"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                placeholder="Account number"
                className="h-10"
              />
            </Field>
            <Field>
              <FieldLabel className="text-xs text-muted-foreground">Account type</FieldLabel>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAccountType("checking")}
                  className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                    accountType === "checking"
                      ? "border-gray-900 bg-gray-900 text-white"
                      : "border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  Checking
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType("savings")}
                  className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                    accountType === "savings"
                      ? "border-gray-900 bg-gray-900 text-white"
                      : "border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  Savings
                </button>
              </div>
            </Field>
            {error && <FieldError errors={[{ message: error }]} />}
          </div>
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-gray-900 text-white hover:bg-gray-800" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add bank account
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
