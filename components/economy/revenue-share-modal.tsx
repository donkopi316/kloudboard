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
  Field,
  FieldLabel,
  FieldError,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Percent } from "lucide-react";
import type { RevenueShareRule } from "@/lib/types/revenue-share.types";
import {
  createRevenueShareRule,
  updateRevenueShareRule,
} from "@/lib/economy/revenue-share";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  percentage: z
    .string()
    .min(1, "Percentage is required")
    .refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0 && parseFloat(val) <= 100, "Must be 1–100"),
  category_ids: z.array(z.string()),
  assigned_to: z.string(),
  is_enabled: z.boolean(),
});

type FormData = z.infer<typeof formSchema>;

interface Category {
  id: string;
  name: string;
  color: string;
}

interface TeamMember {
  user_id: string;
  email: string;
  full_name: string | null;
}

interface RevenueShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  projectId: string;
  userId: string;
  rule?: RevenueShareRule | null;
  incomeCategories: Category[];
  teamMembers: TeamMember[];
}

export function RevenueShareModal({
  isOpen,
  onClose,
  onSuccess,
  projectId,
  userId,
  rule,
  incomeCategories,
  teamMembers,
}: RevenueShareModalProps) {
  const [loading, setLoading] = useState(false);
  const supabase = createClient();
  const { toast } = useToast();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      percentage: "",
      category_ids: [],
      assigned_to: "",
      is_enabled: true,
    },
  });

  useEffect(() => {
    if (isOpen) {
      if (rule) {
        form.reset({
          name: rule.name,
          percentage: rule.percentage.toString(),
          category_ids: rule.category_ids || [],
          assigned_to: rule.assigned_to || "",
          is_enabled: rule.is_enabled,
        });
      } else {
        form.reset({
          name: "",
          percentage: "",
          category_ids: [],
          assigned_to: "",
          is_enabled: true,
        });
      }
    }
  }, [isOpen, rule, form]);

  const onSubmit = async (formData: FormData) => {
    setLoading(true);
    try {
      const percentage = parseFloat(formData.percentage);

      const assignedTo = formData.assigned_to === "none" ? null : formData.assigned_to || null;

      if (rule) {
        await updateRevenueShareRule(supabase, rule.id, {
          name: formData.name,
          percentage,
          category_ids: formData.category_ids,
          assigned_to: assignedTo,
          is_enabled: formData.is_enabled,
        });
        toast({ title: "Rule updated", description: `"${formData.name}" has been updated.` });
      } else {
        await createRevenueShareRule(supabase, {
          user_id: userId,
          project_id: projectId,
          name: formData.name,
          percentage,
          category_ids: formData.category_ids,
          assigned_to: assignedTo,
          is_enabled: formData.is_enabled,
        });
        toast({ title: "Rule created", description: `"${formData.name}" will auto-generate expenses at ${formData.percentage}%.` });
      }

      onSuccess();
      onClose();
    } catch (error: any) {
      console.error("Error saving revenue share rule:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to save rule.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">
          {rule ? "Edit Revenue Share Rule" : "Add Revenue Share Rule"}
        </DialogTitle>
        <DialogDescription className="sr-only">
          {rule ? "Update the revenue share rule." : "Create a rule to auto-generate expenses from income."}
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Percent className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">
              {rule ? "Edit Rule" : "Add Revenue Share"}
            </h2>
            <p className="text-sm text-gray-500">
              {rule ? "Update the revenue share rule" : "Auto-generate expenses from income"}
            </p>
          </div>
        </div>

        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div className="px-5 py-4 space-y-4">
            {/* Name & Percentage */}
            <div className="grid grid-cols-2 gap-3">
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Name
                    </FieldLabel>
                    <Input
                      {...field}
                      id={field.name}
                      placeholder="e.g., Co-founder share"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />

              <Controller
                name="percentage"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                      Percentage
                    </FieldLabel>
                    <div className="relative">
                      <Input
                        {...field}
                        id={field.name}
                        type="number"
                        step="0.01"
                        min="0.01"
                        max="100"
                        placeholder="20"
                        className="pr-8"
                        aria-invalid={fieldState.invalid}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">%</span>
                    </div>
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
            </div>

            {/* Income Categories filter */}
            <Controller
              name="category_ids"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel className="text-xs text-muted-foreground">
                    Income Categories
                  </FieldLabel>
                  <p className="text-[11px] text-gray-400 mb-1.5">
                    Leave empty to apply to all income
                  </p>
                  {incomeCategories.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No income categories yet</p>
                  ) : (
                    <div className="space-y-1 max-h-32 overflow-y-auto rounded-lg border border-[#E4E7EB] p-2">
                      {incomeCategories.map((cat) => (
                        <label
                          key={cat.id}
                          className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-gray-50 cursor-pointer"
                        >
                          <Checkbox
                            checked={field.value.includes(cat.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                field.onChange([...field.value, cat.id]);
                              } else {
                                field.onChange(field.value.filter((id: string) => id !== cat.id));
                              }
                            }}
                          />
                          <div className="flex items-center gap-1.5">
                            <div
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="text-xs text-gray-700">{cat.name}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </Field>
              )}
            />

            {/* Assigned To */}
            <Controller
              name="assigned_to"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">
                    Assign expense to
                  </FieldLabel>
                  <Select
                    name={field.name}
                    value={field.value}
                    onValueChange={field.onChange}
                  >
                    <SelectTrigger id={field.name}>
                      <SelectValue placeholder="Optional — select team member" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {teamMembers.map((member) => (
                        <SelectItem key={member.user_id} value={member.user_id}>
                          {member.full_name || member.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />

            {/* Enabled toggle */}
            <div className="rounded-lg border border-[#E4E7EB] px-4 py-3">
              <Controller
                name="is_enabled"
                control={form.control}
                render={({ field }) => (
                  <label htmlFor={field.name} className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Enabled</p>
                      <p className="text-xs text-gray-500">Auto-generate expenses when income is added</p>
                    </div>
                    <Checkbox
                      id={field.name}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </label>
                )}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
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
              {rule ? "Save" : "Create"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
