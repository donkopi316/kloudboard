"use client";

import { useState, useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Field,
  FieldLabel,
  FieldError,
} from "@/components/ui/field";
import { CreatableCombobox } from "@/components/ui/creatable-combobox";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Loader2, Wallet } from "lucide-react";
import { AITransactionInput } from "@/components/ai-transaction-input";
import { DEFAULT_PAYMENT_METHOD_NAMES } from "@/lib/default-payment-method-names";
import { useAuth } from "@/contexts/auth-context";
import type { ComboboxOption } from "@/components/ui/creatable-combobox";

// Zod schema for form validation
const incomeFormSchema = z.object({
  name: z.string().min(1, "Title is required"),
  description: z.string(),
  amount: z.string().min(1, "Amount is required").refine(
    (val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0,
    "Amount must be a positive number"
  ),
  date: z.string().min(1, "Date is required"),
  category_id: z.string(),
  payment_source: z.string(),
  is_recurring: z.boolean(),
  recurring_interval: z.enum(["weekly", "monthly", "yearly", "custom"]),
  recurring_start_date: z.string(),
  custom_days: z.string().optional(),
});

type IncomeFormData = z.infer<typeof incomeFormSchema>;

interface Category {
  id: string;
  name: string;
  color: string;
}

interface IncomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onDelete?: (id: string) => void | Promise<void>;
  projectId: string;
  income?: {
    id: string;
    name: string;
    description?: string;
    notes?: string;
    amount: number;
    date: string;
    category_id?: string;
    payment_source?: string;
    is_recurring: boolean;
    recurring_interval?: string;
    recurring_start_date?: string;
  } | null;
}

export function IncomeModal({ isOpen, onClose, onSuccess, onDelete, projectId, income }: IncomeModalProps) {
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [paymentSources, setPaymentSources] = useState<Array<{ id: string; name: string }>>([]);
  const [nextPaymentDate, setNextPaymentDate] = useState("");
  const { user } = useAuth();
  const supabase = createClient();
  const { toast } = useToast();

  const form = useForm<IncomeFormData>({
    resolver: zodResolver(incomeFormSchema),
    defaultValues: {
      name: "",
      description: "",
      amount: "",
      date: new Date().toISOString().split("T")[0],
      category_id: "",
      payment_source: "",
      is_recurring: false,
      recurring_interval: "monthly",
      recurring_start_date: new Date().toISOString().split("T")[0],
    },
  });

  const isRecurring = form.watch("is_recurring");
  const watchedDate = form.watch("date");
  const watchedInterval = form.watch("recurring_interval");
  const watchedCustomDays = form.watch("custom_days");

  useEffect(() => {
    if (isOpen) {
      loadCategories();
      loadPaymentSources();
      setNextPaymentManuallyEdited(false);
      setConfirmDelete(false);

      if (income) {
        form.reset({
          name: income.name,
          description: income.notes ?? income.description ?? "",
          amount: income.amount.toString(),
          date: income.date,
          category_id: income.category_id || "",
          payment_source: income.payment_source || "",
          is_recurring: income.is_recurring,
          recurring_interval: income.recurring_interval?.startsWith('custom_') ? 'custom' : (income.recurring_interval as "weekly" | "monthly" | "yearly") || "monthly",
          recurring_start_date: income.recurring_start_date || new Date().toISOString().split("T")[0],
          custom_days: income.recurring_interval?.startsWith('custom_') ? income.recurring_interval.replace('custom_', '') : '',
        });
      } else {
        form.reset({
          name: "",
          description: "",
          amount: "",
          date: new Date().toISOString().split("T")[0],
          category_id: "",
          payment_source: "",
          is_recurring: false,
          recurring_interval: "monthly",
          recurring_start_date: new Date().toISOString().split("T")[0],
          custom_days: "",
        });
      }
    }
  }, [isOpen, income, form]);

  const [nextPaymentManuallyEdited, setNextPaymentManuallyEdited] = useState(false);

  const calculateNextPaymentDate = (date: string, interval: string, customDays?: string): string => {
    const parts = date.split("-");
    if (parts.length !== 3) return "";

    let year = parseInt(parts[0], 10);
    let month = parseInt(parts[1], 10); // 1-12
    const day = parseInt(parts[2], 10);

    if (isNaN(year) || isNaN(month) || isNaN(day)) return "";

    switch (interval) {
      case 'weekly': {
        const d = new Date(Date.UTC(year, month - 1, day + 7));
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      }
      case 'monthly':
        month += 1;
        if (month > 12) { month = 1; year += 1; }
        break;
      case 'yearly':
        year += 1;
        break;
      case 'custom': {
        const days = parseInt(customDays || '0', 10);
        if (days > 0) {
          const d = new Date(Date.UTC(year, month - 1, day + days));
          return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
        }
        return '';
      }
    }

    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  };

  useEffect(() => {
    if (isRecurring && watchedDate && watchedInterval && !nextPaymentManuallyEdited) {
      const formattedDate = calculateNextPaymentDate(watchedDate, watchedInterval, watchedCustomDays);
      setNextPaymentDate(formattedDate);
      form.setValue('recurring_start_date', watchedDate);
    }
  }, [isRecurring, watchedDate, watchedInterval, watchedCustomDays, form, nextPaymentManuallyEdited]);

  const loadCategories = async () => {
    const { data } = await supabase
      .from("categories")
      .select("id, name, color")
      .eq("type", "income")
      .eq("project_id", projectId)
      .order("name");

    setCategories(data || []);
  };

  const loadPaymentSources = async () => {
    const userId = user?.id ?? user?.user?.id;
    const { data } = await supabase
      .from("payment_sources")
      .select("id, name")
      .eq("type", "income")
      .order("name");

    let sources = data ?? [];
    if (userId) {
      const existingLower = new Set(sources.map((s) => s.name.toLowerCase()));
      const toCreate = DEFAULT_PAYMENT_METHOD_NAMES.filter(
        (name) => !existingLower.has(name.toLowerCase())
      );
      if (toCreate.length > 0) {
        const { data: inserted, error } = await supabase
          .from("payment_sources")
          .insert(
            toCreate.map((name) => ({
              user_id: userId,
              name,
              type: "income" as const,
            }))
          )
          .select("id, name");

        if (!error && inserted?.length) {
          sources = [...sources, ...inserted].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
          );
        }
      }
    }

    setPaymentSources(sources);
  };

  const createCategory = async (name: string) => {
    const userId = user?.id ?? user?.user?.id;
    if (!userId) return null;

    const colors = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#14B8A6', '#EC4899'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const { data: newCategory, error } = await supabase
      .from('categories')
      .insert({
        user_id: userId,
        project_id: projectId,
        name: name,
        type: 'income',
        color: randomColor,
      })
      .select()
      .single();

    if (error) {
      toast({
        title: "Error",
        description: "Failed to create category",
        variant: "destructive",
      });
      return null;
    }

    if (newCategory) {
      setCategories(prev => [...prev, newCategory]);
      toast({ title: "Category created", description: `${name} has been added.` });
      return { value: newCategory.id, label: newCategory.name, color: newCategory.color };
    }
    return null;
  };

  const createPaymentSource = async (name: string) => {
    const userId = user?.id ?? user?.user?.id;
    if (!userId) return null;

    const { data: newSource, error } = await supabase
      .from('payment_sources')
      .insert({
        user_id: userId,
        name: name,
        type: 'income',
      })
      .select()
      .single();

    if (error) {
      toast({
        title: "Error",
        description: "Failed to create payment method",
        variant: "destructive",
      });
      return null;
    }

    if (newSource) {
      setPaymentSources(prev => [...prev, newSource]);
      toast({ title: "Payment method created", description: `${name} has been added.` });
      return { value: newSource.id, label: newSource.name };
    }
    return null;
  };

  const handleAIParsed = async (data: any) => {
    let categoryId = "";
    if (data.category) {
      const existingCategory = categories.find(
        (c) => c.name.toLowerCase() === data.category.toLowerCase()
      );

      if (existingCategory) {
        categoryId = existingCategory.id;
      } else {
        const userId = user?.id ?? user?.user?.id;
        if (userId) {
          const colors = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#14B8A6', '#EC4899'];
          const randomColor = colors[Math.floor(Math.random() * colors.length)];

          const { data: newCategory } = await supabase
            .from('categories')
            .insert({
              user_id: userId,
              project_id: projectId,
              name: data.category,
              type: 'income',
              color: randomColor,
            })
            .select()
            .single();

          if (newCategory) {
            setCategories([...categories, newCategory]);
            categoryId = newCategory.id;
          }
        }
      }
    }

    let paymentSourceId = "";
    if (data.payment_source) {
      const existingSource = paymentSources.find(
        (s) => s.name.toLowerCase() === data.payment_source.toLowerCase()
      );

      if (existingSource) {
        paymentSourceId = existingSource.id;
      } else {
        const userId = user?.id ?? user?.user?.id;
        if (userId) {
          const { data: newSource } = await supabase
            .from('payment_sources')
            .insert({
              user_id: userId,
              name: data.payment_source,
              type: 'income',
            })
            .select()
            .single();

          if (newSource) {
            setPaymentSources([...paymentSources, newSource]);
            paymentSourceId = newSource.id;
          }
        }
      }
    }

    // Update form values using React Hook Form
    if (data.name) form.setValue('name', data.name);
    if (data.description || data.notes) form.setValue('description', data.description || data.notes);
    if (data.amount) form.setValue('amount', data.amount.toString());
    // Only overwrite the date if the AI has inferred a specific date or month.
    // This leverages the server-side prompt rules so that phrases like
    // "for the month of February" map to a concrete date in that month.
    if (data.date) form.setValue('date', data.date);
    if (categoryId) form.setValue('category_id', categoryId);
    if (paymentSourceId) form.setValue('payment_source', paymentSourceId);
    if (data.is_recurring !== undefined) form.setValue('is_recurring', data.is_recurring);
    if (data.recurring_interval) form.setValue('recurring_interval', data.recurring_interval);
    if (data.recurring_start_date) form.setValue('recurring_start_date', data.recurring_start_date);
  };

  const onSubmit = async (formData: IncomeFormData) => {
    setLoading(true);

    try {
      const userId = user?.id ?? user?.user?.id;
      if (!userId) throw new Error("Not authenticated");

      const amount = parseFloat(formData.amount);

      const incomeData = {
        user_id: userId,
        project_id: projectId,
        name: formData.name,
        notes: formData.description || null,
        amount: amount,
        date: formData.date,
        category_id: formData.category_id || null,
        payment_source: formData.payment_source || null,
        is_recurring: formData.is_recurring,
        recurring_interval: formData.is_recurring
          ? (formData.recurring_interval === 'custom' ? `custom_${formData.custom_days || '0'}` : formData.recurring_interval)
          : null,
        recurring_start_date: formData.is_recurring ? formData.recurring_start_date : null,
      };

      let error;
      let newIncomeId: string | null = null;
      if (income) {
        const result = await supabase
          .from("income")
          .update(incomeData)
          .eq("id", income.id);
        error = result.error;
      } else {
        const result = await supabase.from("income").insert(incomeData).select("id").single();
        error = result.error;
        newIncomeId = result.data?.id ?? null;
      }

      if (error) throw error;

      // Apply revenue share rules for new income only
      if (!income && newIncomeId) {
        try {
          const { applyRevenueShareRules } = await import("@/lib/economy/revenue-share");
          const shareResult = await applyRevenueShareRules(supabase, projectId, userId, {
            id: newIncomeId,
            name: formData.name,
            amount,
            date: formData.date,
            category_id: formData.category_id || null,
          });
          if (shareResult.created > 0) {
            toast({
              title: "Income added",
              description: `Recorded and ${shareResult.created} revenue share expense${shareResult.created > 1 ? "s" : ""} auto-created.`,
            });
          } else if (shareResult.errors.length > 0) {
            toast({
              title: "Income added",
              description: `Recorded. Revenue share expenses could not be created: ${shareResult.errors[0]}`,
              variant: "destructive",
            });
          } else {
            toast({
              title: "Income added",
              description: "Your income entry has been recorded.",
            });
          }
        } catch (err) {
          // Non-fatal — income was already saved
          toast({
            title: "Income added",
            description: err instanceof Error ? `Recorded. ${err.message}` : "Your income entry has been recorded.",
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: income ? "Income updated" : "Income added",
          description: income
            ? "Your income entry has been updated."
            : "Your income entry has been recorded.",
        });
      }

      form.reset();
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error("Error saving income:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to save income entry.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-visible rounded-2xl border-[#E4E7EB] bg-white p-0 shadow-2xl">
        <DialogTitle className="sr-only">{income ? "Edit Income" : "Add Income"}</DialogTitle>
        <DialogDescription className="sr-only">
          {income ? "Update the income details below." : "Record a new income transaction."}
        </DialogDescription>

        {/* Header */}
        <div className="flex shrink-0 items-center gap-4 border-b border-[#E4E7EB] px-5 py-4">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Wallet className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">
              {income ? "Edit Income" : "Add Income"}
            </h2>
            <p className="text-sm text-gray-500">
              {income ? "Update the income details below" : "Record a new income transaction"}
            </p>
          </div>
        </div>

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {/* AI Input */}
          <div className="px-5 py-4 bg-gray-50 border-b border-[#E4E7EB]">
            <AITransactionInput
              type="income"
              onParsed={handleAIParsed}
              existingPaymentSources={paymentSources.map(s => s.name)}
              existingCategories={categories.map(c => c.name)}
            />
            <p className="text-xs text-gray-400 mt-2">Describe the transaction and AI will fill the form</p>
          </div>

          <div className="px-5 py-4 space-y-4">
            {/* Row 1: Title & Description */}
            <div className="grid grid-cols-2 gap-3 *:min-w-0">
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Title
                    </FieldLabel>
                    <Input
                      {...field}
                      id={field.name}
                      placeholder="e.g., Website project"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />

              <Controller
                name="description"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Description
                    </FieldLabel>
                    <Input
                      {...field}
                      id={field.name}
                      placeholder="Optional"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            </div>

            {/* Row 2: Amount & Date */}
            <div className="grid grid-cols-2 gap-3 *:min-w-0">
              <Controller
                name="amount"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Amount
                    </FieldLabel>
                    <Input
                      {...field}
                      id={field.name}
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />

              <Controller
                name="date"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Date
                    </FieldLabel>
                    <Input
                      {...field}
                      id={field.name}
                      type="date"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            </div>

            {/* Row 3: Category & Payment Method */}
            <div className="grid grid-cols-2 gap-3 *:min-w-0">
              <Controller
                name="category_id"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Category
                    </FieldLabel>
                    <CreatableCombobox
                      options={categories.map(c => ({ value: c.id, label: c.name, color: c.color }))}
                      value={field.value}
                      onValueChange={field.onChange}
                      onCreate={createCategory}
                      placeholder="Select or create..."
                      searchPlaceholder="Search or type to create..."
                      createText="Create"
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />

              <Controller
                name="payment_source"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Payment Method
                    </FieldLabel>
                    <CreatableCombobox
                      options={paymentSources.map(s => ({ value: s.id, label: s.name }))}
                      value={field.value}
                      onValueChange={field.onChange}
                      onCreate={createPaymentSource}
                      placeholder="Select or create..."
                      searchPlaceholder="Search or type to create..."
                      createText="Create"
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            </div>

            {/* Recurring */}
            <div className="rounded-lg border border-[#E4E7EB] px-4 py-3">
              <Controller
                name="is_recurring"
                control={form.control}
                render={({ field }) => (
                  <label htmlFor={field.name} className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Recurring income</p>
                      <p className="text-xs text-gray-500">Automatically repeats on a schedule</p>
                    </div>
                    <Checkbox
                      id={field.name}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </label>
                )}
              />

              {isRecurring && (
                <div className="mt-3 pt-3 border-t border-[#E4E7EB] space-y-3">
                  <div className="grid grid-cols-2 gap-3 *:min-w-0">
                    <Controller
                      name="recurring_interval"
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                            Frequency
                          </FieldLabel>
                          <Select
                            name={field.name}
                            value={field.value}
                            onValueChange={field.onChange}
                          >
                            <SelectTrigger id={field.name}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="weekly">Weekly</SelectItem>
                              <SelectItem value="monthly">Monthly</SelectItem>
                              <SelectItem value="yearly">Yearly</SelectItem>
                              <SelectItem value="custom">Custom</SelectItem>
                            </SelectContent>
                          </Select>
                        </Field>
                      )}
                    />

                    {watchedInterval === 'custom' ? (
                      <Controller
                        name="custom_days"
                        control={form.control}
                        render={({ field }) => (
                          <Field>
                            <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                              Every X days
                            </FieldLabel>
                            <Input
                              {...field}
                              id={field.name}
                              type="number"
                              min="1"
                              placeholder="e.g. 14"
                            />
                          </Field>
                        )}
                      />
                    ) : (
                      <Field>
                        <div className="flex items-center justify-between">
                          <FieldLabel className="text-xs text-muted-foreground">Next Payment</FieldLabel>
                          {nextPaymentManuallyEdited && (
                            <button
                              type="button"
                              className="text-[10px] text-primary hover:underline"
                              onClick={() => {
                                setNextPaymentManuallyEdited(false);
                                const calc = calculateNextPaymentDate(watchedDate, watchedInterval, watchedCustomDays);
                                setNextPaymentDate(calc);
                              }}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                        <Input
                          type="date"
                          value={nextPaymentDate}
                          onChange={(e) => {
                            setNextPaymentDate(e.target.value);
                            setNextPaymentManuallyEdited(true);
                          }}
                        />
                      </Field>
                    )}
                  </div>

                  {watchedInterval === 'custom' && nextPaymentDate && (
                    <p className="text-xs text-muted-foreground">
                      Next payment: {new Date(nextPaymentDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-between">
              <div>
                {income && onDelete && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs text-red-500 hover:text-red-600 hover:bg-red-50"
                    onClick={() => setConfirmDelete(true)}
                  >
                    Delete
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={loading}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={loading}
                  className="bg-gray-900 text-white hover:bg-gray-800"
                >
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {income ? "Save" : "Add"}
                </Button>
              </div>
          </div>
        </form>

        {/* Delete Confirmation */}
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent className="max-w-sm rounded-2xl border-[#E4E7EB]">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete income</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete &quot;{income?.name}&quot;? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <Button
                className="bg-red-600 text-white hover:bg-red-700 rounded-xl"
                disabled={deleting}
                onClick={async () => {
                  if (!income || !onDelete) return;
                  setDeleting(true);
                  try {
                    await onDelete(income.id);
                  } finally {
                    setDeleting(false);
                    setConfirmDelete(false);
                  }
                }}
              >
                {deleting && <Loader2 className="mr-2 h-3 w-3 animate-spin" />}
                Delete
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
