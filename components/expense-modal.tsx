"use client";

import { useState, useEffect, useMemo } from "react";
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
import { Textarea } from "@/components/ui/textarea";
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
import { Loader2, CreditCard, X } from "lucide-react";
import { AITransactionInput } from "@/components/ai-transaction-input";
import { apiFetch, getBackendUrl } from "@/lib/api-client";
import { useAuth } from "@/contexts/auth-context";
import { DEFAULT_PAYMENT_METHOD_NAMES } from "@/lib/default-payment-method-names";

/** Normalize assigned_to from DB (array, JSON string, or single ID) into string[] */
function normalizeAssignedTo(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((id): id is string => typeof id === "string");
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed)
        ? parsed.filter((id: unknown): id is string => typeof id === "string")
        : [trimmed];
    } catch {
      return [trimmed];
    }
  }
  return [];
}

// Zod schema for form validation
const expenseFormSchema = z.object({
  name: z.string().min(1, "Title is required"),
  amount: z.string().min(1, "Amount is required").refine(
    (val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0,
    "Amount must be a positive number"
  ),
  date: z.string().min(1, "Date is required"),
  category_id: z.string(),
  payment_source: z.string(),
  assigned_to: z.array(z.string()).optional(),
  notes: z.string(),
  reference_link: z.string(),
  is_recurring: z.boolean(),
  recurring_interval: z.enum(["weekly", "monthly", "yearly", "custom"]),
  recurring_start_date: z.string(),
  custom_days: z.string().optional(),
  create_payout: z.boolean(),
});

type ExpenseFormData = z.infer<typeof expenseFormSchema>;

interface Category {
  id: string;
  name: string;
  color: string;
}

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onDelete?: (id: string) => void | Promise<void>;
  projectId: string;
  expense?: {
    id: string;
    name: string;
    amount: number;
    date: string;
    category_id?: string;
    payment_source?: string;
    assigned_to?: string[] | string | null;
    notes?: string;
    reference_link?: string;
    is_recurring: boolean;
    recurring_interval?: string;
    recurring_start_date?: string;
  } | null;
}

export function ExpenseModal({ isOpen, onClose, onSuccess, onDelete, projectId, expense }: ExpenseModalProps) {
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [paymentSources, setPaymentSources] = useState<Array<{ id: string; name: string }>>([]);
  const [projectMembers, setProjectMembers] = useState<Array<{ user_id: string; email: string; full_name: string | null }>>([]);
  const [nextPaymentDate, setNextPaymentDate] = useState("");
  const memberOptions = useMemo(
    () =>
      projectMembers.map((member) => ({
        value: member.user_id,
        label: member.full_name || member.email,
      })),
    [projectMembers]
  );

  const { user } = useAuth();
  const supabase = createClient();
  const { toast } = useToast();

  const form = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      name: "",
      amount: "",
      date: new Date().toISOString().split("T")[0],
      category_id: "",
      payment_source: "",
      assigned_to: [],
      notes: "",
      reference_link: "",
      is_recurring: false,
      recurring_interval: "monthly",
      recurring_start_date: new Date().toISOString().split("T")[0],
      create_payout: false,
    },
  });

  const isRecurring = form.watch("is_recurring");
  const watchedDate = form.watch("date");
  const watchedInterval = form.watch("recurring_interval");
  const watchedCustomDays = form.watch("custom_days");
  const watchedAssignedTo = form.watch("assigned_to");
  const hasAssignees = Array.isArray(watchedAssignedTo) && watchedAssignedTo.length > 0;

  // Uncheck create_payout when assignees are cleared
  useEffect(() => {
    if (!hasAssignees) {
      form.setValue("create_payout", false);
    }
  }, [hasAssignees, form]);

  useEffect(() => {
    if (isOpen) {
      loadCategories();
      loadPaymentSources();
      loadProjectMembers();
      setNextPaymentManuallyEdited(false);
      setConfirmDelete(false);

      if (expense) {
        form.reset({
          name: expense.name,
          amount: expense.amount.toString(),
          date: expense.date,
          category_id: expense.category_id || "",
          payment_source: expense.payment_source || "",
          assigned_to: normalizeAssignedTo(expense.assigned_to),
          notes: expense.notes || "",
          reference_link: expense.reference_link || "",
          is_recurring: expense.is_recurring,
          recurring_interval: expense.recurring_interval?.startsWith('custom_') ? 'custom' : (expense.recurring_interval as "weekly" | "monthly" | "yearly") || "monthly",
          recurring_start_date: expense.recurring_start_date || new Date().toISOString().split("T")[0],
          custom_days: expense.recurring_interval?.startsWith('custom_') ? expense.recurring_interval.replace('custom_', '') : '',
          create_payout: false,
        });
      } else {
        form.reset({
          name: "",
          amount: "",
          date: new Date().toISOString().split("T")[0],
          category_id: "",
          payment_source: "",
          assigned_to: [],
          notes: "",
          reference_link: "",
          is_recurring: false,
          recurring_interval: "monthly",
          recurring_start_date: new Date().toISOString().split("T")[0],
          custom_days: "",
          create_payout: false,
        });
      }
    }
  }, [isOpen, expense, form]);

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
      .eq("type", "expense")
      .eq("project_id", projectId)
      .order("name");

    setCategories(data || []);
  };

  const loadPaymentSources = async () => {
    const userId = user?.id ?? user?.user?.id;
    const { data } = await supabase
      .from("payment_sources")
      .select("id, name")
      .eq("type", "expense")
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
              type: "expense" as const,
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

  const loadProjectMembers = async () => {
    if (!projectId) {
      setProjectMembers([]);
      return;
    }

    try {
      const response = await apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" });
      if (!response.ok) {
        throw new Error("Failed to load team members");
      }

      const data = await response.json();
      const members =
        (data?.data?.members ?? data?.members ?? data ?? []) as Array<{
          user_id: string;
          email: string;
          full_name: string | null;
        }>;

      setProjectMembers(
        Array.isArray(members)
          ? members.filter((member) => !!member.user_id && !!member.email)
          : []
      );
    } catch (error) {
      console.error("Error loading project members:", error);
      toast({
        title: "Error",
        description: "Failed to load project team members",
        variant: "destructive",
      });
    }
  };

  const createCategory = async (name: string) => {
    const userId = user?.id ?? user?.user?.id;
    if (!userId) return null;

    const colors = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#6366F1', '#EC4899', '#14B8A6'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const { data: newCategory, error } = await supabase
      .from('categories')
      .insert({
        user_id: userId,
        project_id: projectId,
        name: name,
        type: 'expense',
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
        type: 'expense',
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
          const colors = ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#6366F1', '#EC4899', '#14B8A6'];
          const randomColor = colors[Math.floor(Math.random() * colors.length)];

          const { data: newCategory } = await supabase
            .from('categories')
            .insert({
              user_id: userId,
              project_id: projectId,
              name: data.category,
              type: 'expense',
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
              type: 'expense',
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
    if (data.amount) form.setValue('amount', data.amount.toString());
    if (data.date) form.setValue('date', data.date);
    if (categoryId) form.setValue('category_id', categoryId);
    if (paymentSourceId) form.setValue('payment_source', paymentSourceId);
    if (data.assigned_to) {
      const assignedValue = Array.isArray(data.assigned_to)
        ? data.assigned_to.filter((id: unknown): id is string => typeof id === "string")
        : typeof data.assigned_to === "string"
          ? [data.assigned_to]
          : [];
      form.setValue('assigned_to', assignedValue);
    }
    if (data.notes) form.setValue('notes', data.notes);
    if (data.is_recurring !== undefined) form.setValue('is_recurring', data.is_recurring);
    if (data.recurring_interval) form.setValue('recurring_interval', data.recurring_interval);
    if (data.recurring_start_date) form.setValue('recurring_start_date', data.recurring_start_date);
  };

  const onSubmit = async (formData: ExpenseFormData) => {
    setLoading(true);

    try {
      const userId = user?.id ?? user?.user?.id;
      if (!userId) throw new Error("Not authenticated");

      const amount = parseFloat(formData.amount);
      const assignedTo = Array.isArray(formData.assigned_to)
        ? formData.assigned_to
        : formData.assigned_to
          ? [formData.assigned_to]
          : [];

      const expenseData = {
        user_id: userId,
        project_id: projectId,
        name: formData.name,
        amount: amount,
        date: formData.date,
        category_id: formData.category_id || null,
        payment_source: formData.payment_source || null,
        assigned_to: assignedTo,
        notes: formData.notes || null,
        reference_link: formData.reference_link || null,
        is_recurring: formData.is_recurring,
        recurring_interval: formData.is_recurring
          ? (formData.recurring_interval === 'custom' ? `custom_${formData.custom_days || '0'}` : formData.recurring_interval)
          : null,
        recurring_start_date: formData.is_recurring ? formData.recurring_start_date : null,
      };

      let error;
      if (expense) {
        const result = await supabase
          .from("expenses")
          .update(expenseData)
          .eq("id", expense.id);
        error = result.error;
      } else {
        const result = await supabase.from("expenses").insert(expenseData);
        error = result.error;
      }

      if (error) throw error;

      // Create payout requests for assigned members if checkbox is checked
      let payoutsFailed = 0;
      let payoutsAttempted = false;
      if (formData.create_payout && assignedTo.length > 0 && !expense) {
        payoutsAttempted = true;
        const perPersonAmount = Math.round((amount / assignedTo.length) * 100) / 100;

        const { data: sessionResult } = await supabase.auth.getSession();
        const token = sessionResult.session?.access_token;

        if (!token) {
          payoutsFailed = assignedTo.length;
          console.error("No auth token available for payout creation");
        } else {
          const baseUrl = `${getBackendUrl().replace(/\/$/, "")}/api`;

          for (const memberId of assignedTo) {
            try {
              const res = await fetch(
                `${baseUrl}/projects/${projectId}/economy/payout-lines`,
                {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                  },
                  credentials: "include",
                  body: JSON.stringify({
                    freelancer_user_id: memberId,
                    amount: perPersonAmount,
                    reason: `Expense: ${formData.name}`,
                  }),
                }
              );

              if (!res.ok) {
                let errMsg = "Unknown error";
                try {
                  const errBody = await res.json();
                  errMsg = errBody?.message || errBody?.error || errMsg;
                } catch { /* ignore */ }
                console.error(`Payout creation failed for ${memberId}: ${res.status} — ${errMsg}`);
                payoutsFailed++;
              }
            } catch (err) {
              console.error(`Payout creation error for ${memberId}:`, err);
              payoutsFailed++;
            }
          }
        }
      }

      if (payoutsAttempted && payoutsFailed > 0) {
        toast({
          title: "Expense saved, payout failed",
          description: `Expense recorded but ${payoutsFailed} payout request${payoutsFailed > 1 ? "s" : ""} failed to create. Try adding ${payoutsFailed > 1 ? "them" : "it"} manually from the Payouts tab.`,
          variant: "destructive",
        });
      } else {
        toast({
          title: payoutsAttempted ? "Expense & payout added" : expense ? "Expense updated" : "Expense added",
          description: payoutsAttempted
            ? "Expense recorded and payout request created."
            : expense
              ? "Your expense has been updated successfully."
              : "Your expense has been recorded successfully.",
        });
      }

      form.reset();
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error("Error saving expense:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to save expense.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-visible rounded-2xl border-[#E4E7EB] bg-white p-0 shadow-2xl">
        <DialogTitle className="sr-only">{expense ? "Edit Expense" : "Add Expense"}</DialogTitle>
        <DialogDescription className="sr-only">
          {expense ? "Update the expense details below." : "Record a new expense."}
        </DialogDescription>

        {/* Header */}
        <div className="flex shrink-0 items-center gap-4 border-b border-[#E4E7EB] px-5 py-4">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <CreditCard className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">
              {expense ? "Edit Expense" : "Add Expense"}
            </h2>
            <p className="text-sm text-gray-500">
              {expense ? "Update the expense details below" : "Record a new expense"}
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
              type="expense"
              onParsed={handleAIParsed}
              existingPaymentSources={paymentSources.map(s => s.name)}
              existingCategories={categories.map(c => c.name)}
              teamMembers={projectMembers.map(m => ({ id: m.user_id, name: m.full_name || m.email?.split("@")[0] }))}
              currentData={expense ? {
                name: expense.name,
                amount: expense.amount,
                date: expense.date,
                notes: expense.notes,
                is_recurring: expense.is_recurring,
                recurring_interval: expense.recurring_interval as 'weekly' | 'monthly' | 'yearly' | undefined,
                assigned_to: Array.isArray(expense.assigned_to)
                  ? expense.assigned_to[0] ?? undefined
                  : expense.assigned_to || undefined,
              } : undefined}
              isEditing={!!expense}
            />
            <p className="text-xs text-gray-400 mt-2">Describe the transaction and AI will fill the form</p>
          </div>

          <div className="px-5 py-4 space-y-4">
            {/* Row 1: Title & Amount */}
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
                      placeholder="e.g., Adobe subscription"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />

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
            </div>

            {/* Row 2: Date & Category */}
            <div className="grid grid-cols-2 gap-3 *:min-w-0">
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
            </div>

            {/* Row 3: Payment Source & Assigned To */}
            <div className="grid grid-cols-2 gap-3 *:min-w-0">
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
                      placeholder="Choose a method or add your own..."
                      searchPlaceholder="Search methods or type a new one..."
                      createText="Add method"
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />

              <Controller
                name="assigned_to"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Assigned To
                    </FieldLabel>
                    <CreatableCombobox
                      options={memberOptions}
                      value={field.value ?? []}
                      onValueChange={field.onChange}
                      onCreate={async () => null}
                      placeholder={memberOptions.length ? "Select members..." : "No members found"}
                      searchPlaceholder="Search team members..."
                      createText="Cannot create team members"
                      disabled={memberOptions.length === 0}
                      multiple
                      renderValue={(selected, remove) => (
                        <div className="flex flex-wrap gap-1">
                          {selected.map((option) => (
                            <span
                              key={option.value}
                              className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700"
                            >
                              {option.label}
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  remove(option.value);
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter" || event.key === " ") {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    remove(option.value);
                                  }
                                }}
                                className="text-gray-500 hover:text-gray-700 focus:outline-none cursor-pointer"
                                aria-label={`Remove ${option.label}`}
                              >
                                <X className="h-3 w-3" />
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            </div>

            {/* Notes */}
            <Controller
              name="notes"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                    Notes
                  </FieldLabel>
                  <Textarea
                    {...field}
                    id={field.name}
                    placeholder="Optional"
                    rows={2}
                    className="resize-none"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />

            {/* Create Payout — always visible on create, disabled without assignees */}
            {!expense && (
              <Controller
                name="create_payout"
                control={form.control}
                render={({ field }) => (
                  <label
                    htmlFor="create_payout"
                    className={`flex items-center gap-2.5 ${hasAssignees ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}
                  >
                    <Checkbox
                      id="create_payout"
                      checked={hasAssignees && field.value}
                      onCheckedChange={(checked) => {
                        if (hasAssignees) field.onChange(checked);
                      }}
                      disabled={!hasAssignees}
                    />
                    <span className="text-xs text-gray-500">
                      {hasAssignees
                        ? `Also create a payout request for the assigned ${(watchedAssignedTo?.length ?? 0) > 1 ? "members" : "member"}`
                        : "Assign a member to also create a payout request"}
                    </span>
                  </label>
                )}
              />
            )}

            {/* Recurring */}
            <div className="rounded-lg border border-[#E4E7EB] px-4 py-3">
              <Controller
                name="is_recurring"
                control={form.control}
                render={({ field }) => (
                  <label htmlFor={field.name} className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Recurring expense</p>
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
                {expense && onDelete && (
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
                  {expense ? "Save" : "Add"}
                </Button>
              </div>
          </div>
        </form>

        {/* Delete Confirmation */}
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent className="max-w-sm rounded-2xl border-[#E4E7EB]">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete expense</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete &quot;{expense?.name}&quot;? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <Button
                className="bg-red-600 text-white hover:bg-red-700 rounded-xl"
                disabled={deleting}
                onClick={async () => {
                  if (!expense || !onDelete) return;
                  setDeleting(true);
                  try {
                    await onDelete(expense.id);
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
