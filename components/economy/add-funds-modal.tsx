"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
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
  method: z.enum(["bank_transfer", "card"], {
    required_error: "Select a deposit method",
  }),
  note: z.string().optional(),
});

export type AddFundsFormData = z.infer<typeof formSchema>;

interface AddFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: AddFundsFormData) => void;
}

export function AddFundsModal({ isOpen, onClose, onSubmit }: AddFundsModalProps) {
  const form = useForm<AddFundsFormData>({
    resolver: zodResolver(formSchema),
    defaultValues: { amount: "", method: "bank_transfer", note: "" },
  });

  const loading = form.formState.isSubmitting;

  const handleSubmit = (data: AddFundsFormData) => {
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
        <DialogTitle className="sr-only">Add Funds</DialogTitle>
        <DialogDescription className="sr-only">Deposit funds into your wallet.</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Wallet className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Add Funds</h2>
            <p className="text-sm text-gray-500">Deposit money into your wallet</p>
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
                      className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                        field.value === "bank_transfer"
                          ? "border-gray-900 bg-gray-900 text-white"
                          : "border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      Bank Transfer
                    </button>
                    <button
                      type="button"
                      onClick={() => field.onChange("card")}
                      className={`h-10 rounded-lg border text-sm font-medium transition-colors ${
                        field.value === "card"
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
                Add Funds
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
