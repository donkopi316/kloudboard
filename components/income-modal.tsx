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
import { AddCompanyModal } from "@/components/add-company-modal";
import { IncomeTypeSelector } from "@/components/income-type-selector";
import { useAuth } from "@/contexts/auth-context";
interface Category {
  id: string;
  name: string;
  color: string;
}

interface IncomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  projectId: string;
  income?: {
    id: string;
    name: string;
    amount: number;
    date: string;
    category_id?: string;
    payment_source?: string;
    client_name?: string;
    notes?: string;
    reference_link?: string;
    income_type?: string;
    is_recurring: boolean;
    recurring_interval?: string;
    recurring_start_date?: string;
  } | null;
}

export function IncomeModal({ isOpen, onClose, onSuccess, projectId, income }: IncomeModalProps) {
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [paymentSources, setPaymentSources] = useState<Array<{ id: string; name: string }>>([]);
  const [companies, setCompanies] = useState<Array<{ id: string; name: string }>>([]);
  const [isRecurring, setIsRecurring] = useState(false);
  const [nextPaymentDate, setNextPaymentDate] = useState("");
  const [incomeType, setIncomeType] = useState<'ad_revenue' | 'sponsorship' | 'membership' | 'other' | null>(null);
  const [showPaymentSourceModal, setShowPaymentSourceModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const { user } = useAuth();
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const supabase = createClient();
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    name: "",
    amount: "",
    date: new Date().toISOString().split("T")[0],
    category_id: "",
    payment_source: "",
    company_id: "",
    client_name: "",
    notes: "",
    reference_link: "",
    recurring_interval: "monthly",
    recurring_start_date: new Date().toISOString().split("T")[0],
  });

  useEffect(() => {
    if (isOpen) {
      loadCategories();
      loadPaymentSources();
      loadCompanies();

      if (income) {
        setFormData({
          name: income.name,
          amount: income.amount.toString(),
          date: income.date,
          category_id: income.category_id || "",
          payment_source: income.payment_source || "",
          company_id: "",
          client_name: income.client_name || "",
          notes: income.notes || "",
          reference_link: income.reference_link || "",
          recurring_interval: income.recurring_interval || "monthly",
          recurring_start_date: income.recurring_start_date || new Date().toISOString().split("T")[0],
        });
        setIsRecurring(income.is_recurring);
        setIncomeType(
          (income.income_type as 'ad_revenue' | 'sponsorship' | 'membership' | 'other') || 'other'
        );
      } else {
        setFormData({
          name: "",
          amount: "",
          date: new Date().toISOString().split("T")[0],
          category_id: "",
          payment_source: "",
          company_id: "",
          client_name: "",
          notes: "",
          reference_link: "",
          recurring_interval: "monthly",
          recurring_start_date: new Date().toISOString().split("T")[0],
        });
        setIsRecurring(false);
        setIncomeType(null);
      }
    }
  }, [isOpen, income]);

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
      .eq("type", "income")
      .eq("project_id", projectId)
      .order("name");

    setCategories(data || []);
  };

  const loadPaymentSources = async () => {
    const { data } = await supabase
      .from("payment_sources")
      .select("id, name")
      .eq("type", "income")
      .order("name");

    setPaymentSources(data || []);
  };

  const loadCompanies = async () => {
    const { data } = await supabase
      .from("companies")
      .select("id, name")
      .order("name");

    setCompanies(data || []);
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

    setFormData({
      ...formData,
      name: data.name || formData.name,
      amount: data.amount?.toString() || formData.amount,
      date: data.date || formData.date,
      category_id: categoryId,
      payment_source: paymentSourceId,
      company_id: formData.company_id,
      client_name: data.company_name || formData.client_name,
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
      if (income) {
        const incomeData = {
          user_id: userId,
          project_id: projectId,
          name: formData.name,
          amount: amount,
          date: formData.date,
          income_type: incomeType || 'other',
          category_id: formData.category_id || null,
          payment_source: formData.payment_source || null,
          company_id: formData.company_id || null,
          client_name: formData.client_name || null,
          notes: formData.notes || null,
          is_recurring: isRecurring,
          recurring_interval: isRecurring ? formData.recurring_interval : null,
          recurring_start_date: isRecurring ? formData.recurring_start_date : null,
        };

        const result = await supabase
          .from("income")
          .update(incomeData)
          .eq("id", income.id);
        error = result.error;
      } else {
        const incomeData = {
          user_id: userId,
          project_id: projectId,
          name: formData.name,
          amount: amount,
          date: formData.date,
          income_type: incomeType || 'other',
          category_id: formData.category_id || null,
          payment_source: formData.payment_source || null,
          company_id: formData.company_id || null,
          client_name: formData.client_name || null,
          notes: formData.notes || null,
          is_recurring: isRecurring,
          recurring_interval: isRecurring ? formData.recurring_interval : null,
          recurring_start_date: isRecurring ? formData.recurring_start_date : null,
        };

        const result = await supabase.from("income").insert(incomeData);
        error = result.error;
      }

      if (error) throw error;

      toast({
        title: income ? "Income updated" : "Income added",
        description: income
          ? "Your income entry has been updated successfully."
          : "Your income entry has been created successfully.",
      });

      setFormData({
        name: "",
        amount: "",
        date: new Date().toISOString().split("T")[0],
        category_id: "",
        payment_source: "",
        company_id: "",
        client_name: "",
        notes: "",
        reference_link: "",
        recurring_interval: "monthly",
        recurring_start_date: new Date().toISOString().split("T")[0],
      });
      setIsRecurring(false);
      setIncomeType(null);

      onSuccess();
      onClose();
    } catch (error: any) {
      console.error("Error creating income:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to create income entry.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#F9FAFB]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#1A202C]">{income ? "Edit Income" : "Add Income"}</DialogTitle>
          <DialogDescription className="text-sm text-[#6B7280]">
            {!incomeType ? 'Select the type of income' : (income ? 'Update the income details' : 'Record a new income transaction for your channel')}
          </DialogDescription>
        </DialogHeader>

        {!incomeType ? (
          <IncomeTypeSelector onSelect={(type) => setIncomeType(type)} />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIncomeType(null)}
              className="mb-4"
            >
              ← Change income type
            </Button>

            <AITransactionInput
              type="income"
              onParsed={handleAIParsed}
              existingPaymentSources={paymentSources.map(s => s.name)}
            />

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-gray-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[#F9FAFB] px-3 font-medium tracking-wide text-gray-500">
                  OR FILL MANUALLY
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">
                  Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="name"
                  placeholder="e.g., Ad Revenue, Sponsorship"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="amount">
                  Amount <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">
                  Date <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="date"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <div className="flex gap-2">
                  <Select
                    value={formData.category_id}
                    onValueChange={(value) => setFormData({ ...formData, category_id: value })}
                  >
                    <SelectTrigger className="flex-1">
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
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="payment_source">Payment Source</Label>
                <div className="flex gap-2">
                  <Select
                    value={formData.payment_source}
                    onValueChange={(value) => setFormData({ ...formData, payment_source: value })}
                  >
                    <SelectTrigger className="flex-1">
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
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {incomeType === 'sponsorship' && (
                <div className="space-y-2">
                  <Label htmlFor="company">Company <span className="text-destructive">*</span></Label>
                  <div className="flex gap-2">
                    <Select
                      value={formData.company_id}
                      onValueChange={(value) => setFormData({ ...formData, company_id: value })}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select company" />
                      </SelectTrigger>
                      <SelectContent>
                        {companies.map((company) => (
                          <SelectItem key={company.id} value={company.id}>
                            {company.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setShowCompanyModal(true)}
                      title="Add new company"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                placeholder="Additional details..."
                rows={3}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </div>

            <div className="space-y-4">
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="recurring"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="recurring" className="cursor-pointer">
                  This is recurring income
                </Label>
              </div>

              {isRecurring && (
                <div className="grid grid-cols-2 gap-4 pl-6">
                  <div className="space-y-2">
                    <Label htmlFor="recurring_interval">Frequency</Label>
                    <Select
                      value={formData.recurring_interval}
                      onValueChange={(value) =>
                        setFormData({ ...formData, recurring_interval: value })
                      }
                    >
                      <SelectTrigger>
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
                    <Label htmlFor="next_payment_date">Next Payment Date</Label>
                    <Input
                      id="next_payment_date"
                      type="text"
                      value={nextPaymentDate ? new Date(nextPaymentDate).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      }) : ''}
                      disabled
                      className="bg-muted"
                    />
                    <p className="text-xs text-muted-foreground">
                      Auto-calculated based on frequency
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={loading}
                className="bg-[#2463eb] text-white hover:bg-[#4a7cf5] active:bg-[#1d4ed8]"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {income ? "Update Income" : "Add Income"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>

      <AddPaymentSourceModal
        isOpen={showPaymentSourceModal}
        onClose={() => setShowPaymentSourceModal(false)}
        type="income"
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
        type="income"
        projectId={projectId}
        onAdd={(category) => {
          setCategories([...categories, category]);
          setFormData({ ...formData, category_id: category.id });
        }}
        onUpdate={loadCategories}
      />

      <AddCompanyModal
        isOpen={showCompanyModal}
        onClose={() => setShowCompanyModal(false)}
        onAdd={(company) => {
          setCompanies([...companies, company]);
          setFormData({ ...formData, company_id: company.id });
        }}
      />
    </Dialog>
  );
}
