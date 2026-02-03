"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Loader2, CreditCard } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";

interface AddPaymentSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'income' | 'expense';
  onAdd: (source: { id: string; name: string }) => void;
  paymentSources: Array<{ id: string; name: string }>;
  onUpdate: () => void;
}

export function AddPaymentSourceModal({ isOpen, onClose, type, onAdd }: AddPaymentSourceModalProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const supabase = createClient();
  const { toast } = useToast();
  const { user } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Payment method name is required");
      return;
    }

    setLoading(true);
    try {
      const userId = user?.id ?? user?.user?.id;
      if (!userId) throw new Error("Not authenticated");

      const { data: newSource, error: dbError } = await supabase
        .from('payment_sources')
        .insert({
          user_id: userId,
          name: name.trim(),
          type: type,
        })
        .select()
        .single();

      if (dbError) throw dbError;

      if (newSource) {
        onAdd(newSource);
        toast({
          title: "Payment method added",
          description: `${name} has been added.`,
        });
        setName("");
        onClose();
      }
    } catch (err: any) {
      console.error('Error creating payment source:', err);
      toast({
        title: "Error",
        description: err.message || "Failed to add payment method.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as any);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Add Payment Method</DialogTitle>
        <DialogDescription className="sr-only">
          Create a new payment method to track your transactions
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <CreditCard className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">
              Add Payment Method
            </h2>
            <p className="text-sm text-gray-500">
              For {type === 'income' ? 'receiving' : 'paying'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4">
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor="source_name" className="text-xs text-muted-foreground">
                Payment Method Name
              </FieldLabel>
              <Input
                id="source_name"
                placeholder="e.g., PayPal, Revolut, Credit Card"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                onKeyDown={handleKeyDown}
                autoFocus
                aria-invalid={!!error}
              />
              {error && <FieldError errors={[{ message: error }]} />}
            </Field>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center gap-4">
            <div className="flex items-center gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">↵</kbd>
                <span>Submit</span>
              </span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={loading}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={loading || !name.trim()}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
