"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus } from "lucide-react";
import { AITransactionInput } from "@/components/ai-transaction-input";
import { AddPaymentSourceModal } from "@/components/add-payment-source-modal";
import { AddCategoryModal } from "@/components/add-category-modal";
import { useAuth } from "@/contexts/auth-context";
interface Category {
  id: string;
  name: string;
  color: string;
}

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  projectId: string;
  expense?: {
    id: string;
    name: string;
    amount: number;
    date: string;
    category_id?: string;
    payment_source?: string;
    assigned_to?: string;
    notes?: string;
    reference_link?: string;
    is_recurring: boolean;
    recurring_interval?: string;
    recurring_start_date?: string;
  } | null;
}

export function ExpenseModal({ isOpen, onClose, onSuccess, projectId, expense }: ExpenseModalProps) {
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [paymentSources, setPaymentSources] = useState<Array<{ id: string; name: string }>>([]);
  const [isRecurring, setIsRecurring] = useState(false);
  const { user } = useAuth();
  const [nextPaymentDate, setNextPaymentDate] = useState("");
  const [showPaymentSourceModal, setShowPaymentSourceModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const supabase = createClient();
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    name: "",
    amount: "",
    date: new Date().toISOString().split("T")[0],
    category_id: "",
    payment_source: "",
    assigned_to: "",
    notes: "",
    reference_link: "",
    recurring_interval: "monthly",
    recurring_start_date: new Date().toISOString().split("T")[0],
  });

  useEffect(() => {
    if (isOpen) {
      loadCategories();
      loadPaymentSources();

      if (expense) {
        setFormData({
          name: expense.name,
          amount: expense.amount.toString(),
          date: expense.date,
          category_id: expense.category_id || "",
          payment_source: expense.payment_source || "",
          assigned_to: expense.assigned_to || "",
          notes: expense.notes || "",
          reference_link: expense.reference_link || "",
          recurring_interval: expense.recurring_interval || "monthly",
          recurring_start_date: expense.recurring_start_date || new Date().toISOString().split("T")[0],
        });
        setIsRecurring(expense.is_recurring);
      } else {
        setFormData({
          name: "",
          amount: "",
          date: new Date().toISOString().split("T")[0],
          category_id: "",
          payment_source: "",
          assigned_to: "",
          notes: "",
          reference_link: "",
          recurring_interval: "monthly",
          recurring_start_date: new Date().toISOString().split("T")[0],
        });
        setIsRecurring(false);
      }
    }
  }, [isOpen, expense]);

  useEffect(() => {
    if (isRecurring && formData.date && formData.recurring_interval) {
      const baseDate = new Date(formData.date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let nextDate = new Date(baseDate);

      while (nextDate <= today) {
        switch (formData.recurring_interval) {
          case 'daily':
            nextDate.setDate(nextDate.getDate() + 1);
            break;
          case 'weekly':
            nextDate.setDate(nextDate.getDate() + 7);
            break;
          case 'monthly':
            nextDate.setMonth(nextDate.getMonth() + 1);
            break;
          case 'yearly':
            nextDate.setFullYear(nextDate.getFullYear() + 1);
            break;
        }
      }

      const formattedDate = nextDate.toISOString().split('T')[0];
      setNextPaymentDate(formattedDate);
      setFormData(prev => ({ ...prev, recurring_start_date: formData.date }));
    }
  }, [isRecurring, formData.date, formData.recurring_interval]);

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
    const { data } = await supabase
      .from("payment_sources")
      .select("id, name")
      .eq("type", "expense")
      .order("name");

    setPaymentSources(data || []);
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

    setFormData({
      ...formData,
      name: data.name || formData.name,
      amount: data.amount?.toString() || formData.amount,
      date: data.date || formData.date,
      category_id: categoryId,
      payment_source: paymentSourceId,
      assigned_to: data.assigned_to || formData.assigned_to,
      notes: data.notes || formData.notes,
      recurring_interval: data.recurring_interval || formData.recurring_interval,
      recurring_start_date: data.recurring_start_date || formData.recurring_start_date,
    });
    setIsRecurring(data.is_recurring || false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const userId = user?.id ?? user?.user?.id;
      if (!userId) throw new Error("Not authenticated");

      const amount = parseFloat(formData.amount);

      let error;
      if (expense) {
        const expenseData = {
          user_id: userId,
          project_id: projectId,
          name: formData.name,
          amount: amount,
          date: formData.date,
          category_id: formData.category_id || null,
          payment_source: formData.payment_source || null,
          assigned_to: formData.assigned_to || null,
          notes: formData.notes || null,
          reference_link: formData.reference_link || null,
          is_recurring: isRecurring,
          recurring_interval: isRecurring ? formData.recurring_interval : null,
          recurring_start_date: isRecurring ? formData.recurring_start_date : null,
        };

        const result = await supabase
          .from("expenses")
          .update(expenseData)
          .eq("id", expense.id);
        error = result.error;
      } else {
        const expenseData = {
          user_id: userId,
          project_id: projectId,
          name: formData.name,
          amount: amount,
          date: formData.date,
          category_id: formData.category_id || null,
          payment_source: formData.payment_source || null,
          assigned_to: formData.assigned_to || null,
          notes: formData.notes || null,
          reference_link: formData.reference_link || null,
          is_recurring: isRecurring,
          recurring_interval: isRecurring ? formData.recurring_interval : null,
          recurring_start_date: isRecurring ? formData.recurring_start_date : null,
        };

        const result = await supabase.from("expenses").insert(expenseData);
        error = result.error;
      }

      if (error) throw error;

      toast({
        title: expense ? "Expense updated" : "Expense added",
        description: expense
          ? "Your expense has been updated successfully."
          : "Your expense has been recorded successfully.",
      });

      setFormData({
        name: "",
        amount: "",
        date: new Date().toISOString().split("T")[0],
        category_id: "",
        payment_source: "",
        assigned_to: "",
        notes: "",
        reference_link: "",
        recurring_interval: "monthly",
        recurring_start_date: new Date().toISOString().split("T")[0],
      });
      setIsRecurring(false);

      onSuccess();
      onClose();
    } catch (error: any) {
      console.error("Error creating expense:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to create expense.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[hsl(210deg_20%_98.04%)] !rounded-[5px] shadow-none">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#1A202C]">{expense ? "Edit Expense" : "Add Expense"}</DialogTitle>
          <DialogDescription className="text-sm text-[#6B7280]">
            {expense ? "Update the expense details" : "Record a new expense for your channel"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <AITransactionInput
            type="expense"
            onParsed={handleAIParsed}
            existingPaymentSources={paymentSources.map(s => s.name)}
            currentData={expense ? {
              name: expense.name,
              amount: expense.amount,
              date: expense.date,
              notes: expense.notes,
              is_recurring: expense.is_recurring,
              recurring_interval: expense.recurring_interval as 'daily' | 'weekly' | 'monthly' | 'yearly' | undefined,
              assigned_to: expense.assigned_to,
            } : undefined}
            isEditing={!!expense}
          />

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[#E4E7EB]" />
            </div>
            <div className="relative flex justify-center text-[11px] font-medium uppercase tracking-wider">
              <span className="bg-white px-3 text-[#9CA3AF]">
                Or fill manually
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-[#212121] text-base font-semibold">
                Name
                <span className="ml-0.5 relative -top-0.5 text-base text-[#FF0000]">*</span>
              </Label>
              <Input
                id="name"
                placeholder="e.g., Camera Equipment, Software"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                className="rounded-[5px] shadow-none placeholder:text-[#707070] placeholder:not-italic"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="amount" className="text-[#212121] text-base font-semibold">
                Amount
                <span className="ml-0.5 relative -top-0.5 text-base text-[#FF0000]">*</span>
              </Label>
              <Input
                id="amount"
                type="number"
                step="0.01"
                placeholder="0.00"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                required
                className="rounded-[5px] shadow-none placeholder:text-[#a0a0a0]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="date" className="text-[#212121] text-base font-semibold">
                Date
                <span className="ml-0.5 relative -top-0.5 text-base text-[#FF0000]">*</span>
              </Label>
              <Input
                id="date"
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                required
                className="rounded-[5px] shadow-none"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="category" className="text-[#212121] text-base font-semibold">Category</Label>
              <div className="flex gap-2">
                <Select
                  value={formData.category_id}
                  onValueChange={(value) => setFormData({ ...formData, category_id: value })}
                >
                  <SelectTrigger className="flex-1 rounded-[5px] shadow-none border-[#E0E0E0]">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        <div className="flex items-center gap-2">
                          <div
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: category.color }}
                          />
                          {category.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setShowCategoryModal(true)}
                  title="Add new category"
                  className="!rounded-[5px] shadow-none border-[#E0E0E0] bg-white hover:bg-gray-50 hover:border-gray-300 active:bg-gray-100"
                >
                  <Plus className="h-5 w-5 font-bold text-[#212121]" />
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="payment_source" className="text-[#1A202C] text-sm font-bold">Payment Source</Label>
              <div className="flex gap-2">
                <Select
                  value={formData.payment_source}
                  onValueChange={(value) => setFormData({ ...formData, payment_source: value })}
                >
                  <SelectTrigger className="flex-1 rounded-[5px] shadow-none">
                    <SelectValue placeholder="Select payment source" />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentSources.map((source) => (
                      <SelectItem key={source.id} value={source.id}>
                        {source.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setShowPaymentSourceModal(true)}
                  title="Add new payment source"
                  className="!rounded-[5px] shadow-none border-[#E4E7EB] bg-white hover:bg-gray-50 hover:border-gray-300 active:bg-gray-100"
                >
                  <Plus className="h-5 w-5 font-bold text-[#1A202C]" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="assigned_to" className="text-[#1A202C] text-sm font-bold">Assigned To</Label>
              <Input
                id="assigned_to"
                placeholder="e.g., Team Member Name"
                value={formData.assigned_to}
                onChange={(e) => setFormData({ ...formData, assigned_to: e.target.value })}
                className="rounded-[5px] shadow-none placeholder:text-[#C2CAD4] placeholder:not-italic"
              />
              <p className="text-xs text-[#6B7280]">
                Team member assignment (coming soon)
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes" className="text-[#1A202C] text-sm font-bold">Notes</Label>
            <Textarea
              id="notes"
              placeholder="Additional details..."
              rows={3}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="rounded-[5px] shadow-none placeholder:text-[#C2CAD4] placeholder:not-italic"
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="recurring"
                checked={isRecurring}
                onCheckedChange={(checked) => setIsRecurring(checked === true)}
                className="rounded-[5px] shadow-none"
              />
              <Label htmlFor="recurring" className="cursor-pointer text-[#1A202C] text-sm">
                This is a recurring expense
              </Label>
            </div>

            {isRecurring && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="recurring_interval" className="text-[#1A202C] text-sm font-medium">Frequency</Label>
                  <Select
                    value={formData.recurring_interval}
                    onValueChange={(value) =>
                      setFormData({ ...formData, recurring_interval: value })
                    }
                  >
                    <SelectTrigger className="rounded-[5px] shadow-none border-[#E0E7ED]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="yearly">Yearly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="next_payment_date" className="text-[#1A202C] text-sm font-medium">Next Payment Date</Label>
                  <Input
                    id="next_payment_date"
                    type="text"
                    value={nextPaymentDate ? new Date(nextPaymentDate).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    }) : ''}
                    disabled
                    className="rounded-[5px] shadow-none bg-white text-[#6B7280] border-[#E0E7ED]"
                  />
                  <p className="text-xs text-[#6B7280]">
                    Auto-calculated based on frequency
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="h-[36px] !rounded-[5px] shadow-none border-[#E0E7ED] bg-white text-[#1A202C] hover:bg-[#F9FAFB] hover:border-[#D1D5DB] active:bg-[#F3F4F6]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="h-[36px] !rounded-[5px] shadow-none border-0 bg-[#2563EB] text-white hover:bg-[#1d4ed8] active:bg-[#1e40af]"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {expense ? "Update Expense" : "Add Expense"}
            </Button>
          </div>
        </form>
      </DialogContent>

      <AddPaymentSourceModal
        isOpen={showPaymentSourceModal}
        onClose={() => setShowPaymentSourceModal(false)}
        type="expense"
        paymentSources={paymentSources}
        onAdd={(source) => {
          setPaymentSources([...paymentSources, source]);
          setFormData({ ...formData, payment_source: source.id });
        }}
        onUpdate={loadPaymentSources}
      />

      <AddCategoryModal
        isOpen={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        type="expense"
        projectId={projectId}
        onAdd={(category) => {
          setCategories([...categories, category]);
          setFormData({ ...formData, category_id: category.id });
        }}
        onUpdate={loadCategories}
      />
    </Dialog>
  );
}
