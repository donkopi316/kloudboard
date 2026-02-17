"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Loader2, ArrowDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldError, FieldDescription } from "@/components/ui/field";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const formSchema = z.object({
  amount: z
    .string()
    .min(1, "Amount is required")
    .refine((v) => !isNaN(Number(v)) && Number(v) > 0, "Must be a positive number"),
  note: z.string().optional(),
});

export type WithdrawFormData = z.infer<typeof formSchema>;

interface WithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: WithdrawFormData) => void;
  walletBalance: number;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function WithdrawModal({ isOpen, onClose, onSubmit, walletBalance }: WithdrawModalProps) {
  const form = useForm<WithdrawFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: { amount: "", note: "" },
  });

  const loading = form.formState.isSubmitting;

  const handleSubmit = (data: WithdrawFormData) => {
    if (Number(data.amount) > walletBalance) {
      form.setError("amount", { message: "Exceeds available balance" });
      return;
    }
    onSubmit(data);
    form.reset();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          form.reset();
          onClose();
        }
      }}
    >
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Withdraw Funds</DialogTitle>
        <DialogDescription className="sr-only">Withdraw funds from your wallet.</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <ArrowDownRight className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Withdraw Funds</h2>
            <p className="text-sm text-gray-500">Transfer money out of your wallet</p>
          </div>
        </div>

        {/* Form */}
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
                  <FieldDescription>
                    Available balance: {formatCurrency(walletBalance)}
                  </FieldDescription>
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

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

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center gap-4">
            <div className="flex items-center gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">Tab</kbd>
                <span>Navigate</span>
              </span>
              <span className="flex items-center gap-1.5">
                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">&crarr;</kbd>
                <span>Submit</span>
              </span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => { form.reset(); onClose(); }}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Withdraw
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
