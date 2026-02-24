"use client";

import { useState } from "react";
import { Loader2, CreditCard } from "lucide-react";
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

interface AddCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddCardModal({ isOpen, onClose, onSuccess }: AddCardModalProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [last4, setLast4] = useState("");
  const [nickname, setNickname] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const digits = last4.replace(/\D/g, "");
    if (digits.length !== 4) {
      setError("Enter the last 4 digits of your card");
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch("/api/wallet/funding-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "card",
          last4: digits,
          display_name: nickname.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message ?? json.error ?? "Failed to add card");
      toast({ title: "Card added", description: "You can use it to add funds." });
      setLast4("");
      setNickname("");
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to add card";
      setError(msg);
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Add card</DialogTitle>
        <DialogDescription className="sr-only">Register a card for deposits.</DialogDescription>
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <CreditCard className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Add card</h2>
            <p className="text-sm text-gray-500">Save a card for adding funds (last 4 digits only for now)</p>
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-4">
            <Field>
              <FieldLabel className="text-xs text-muted-foreground">Last 4 digits of card</FieldLabel>
              <Input
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="1234"
                className="h-10"
                maxLength={4}
              />
            </Field>
            <Field>
              <FieldLabel className="text-xs text-muted-foreground">Nickname (optional)</FieldLabel>
              <Input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Personal Visa"
                className="h-10"
              />
            </Field>
            {error && <FieldError errors={[{ message: error }]} />}
          </div>
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-gray-900 text-white hover:bg-gray-800" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Add card
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
