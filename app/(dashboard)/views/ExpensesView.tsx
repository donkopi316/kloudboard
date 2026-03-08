"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Plus, Edit2, Trash2, Download, ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ExpenseModal } from "@/components/expense-modal";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { User } from "@supabase/supabase-js";
import { useAuth } from "@/contexts/auth-context";
interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  category_id?: string;
  is_recurring: boolean;
  recurring_interval?: string;
  recurring_start_date?: string;
  payment_source?: string;
  notes?: string;
  reference_link?: string;
  assigned_to?: string;
  project_id: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}

export default function ExpensesPage() {
  const [user, setUser] = useState<User | null>(null);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const router = useRouter();
  const supabase = createClient();
  const { toast } = useToast();
  const { permissions, loading: permissionsLoading } = useProjectPermissions(currentProjectId);
  const { user: authUser } = useAuth();

  useEffect(() => {
    if (!permissionsLoading && currentProjectId && permissions) {
      if (permissions.is_owner) {
        return;
      }

      if (!permissions.can_view_expenses) {
        toast({
          title: "Access Denied",
          description: "You don't have permission to view expenses",
          variant: "destructive",
        });
        router.push("/dashboard");
      }
    }
  }, [permissions, permissionsLoading, currentProjectId, router, toast]);

  const loadExpenses = useCallback(async (projectId: string) => {
    const { data, error } = await supabase
      .from("expenses")
      .select("*")
      .eq("project_id", projectId)
      .order("date", { ascending: false });

    if (error) {
      console.error("Error loading expenses:", error);
      toast({
        title: "Error",
        description: "Failed to load expenses. Please try again.",
        variant: "destructive",
      });
      return;
    }

    setExpenses(data || []);
  }, [supabase, toast]);

  useEffect(() => {
    async function loadData() {
      if (!authUser) {
        router.push("/login");
        return;
      }

      setUser(authUser.user);

      const savedProjectId = localStorage.getItem("selectedProjectId");
      const { data: projectsData } = await supabase
        .from("projects")
        .select("*")
        .order("updated_at", { ascending: false });

      const initialProjectId =
        savedProjectId && projectsData?.some(p => p.id === savedProjectId)
          ? savedProjectId
          : projectsData && projectsData.length > 0
            ? projectsData[0].id
            : "";

      setCurrentProjectId(initialProjectId);

      const { data: categoriesData } = await supabase
        .from("categories")
        .select("*")
        .eq("type", "expense");

      setCategories(categoriesData || []);

      if (initialProjectId) {
        await loadExpenses(initialProjectId);
      }

      setLoading(false);
    }

    loadData();
  }, []);

  useEffect(() => {
    const handleProjectChange = async (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
      await loadExpenses(newProjectId);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
    };
  }, [loadExpenses]);

  const totalExpenses = useMemo(() => {
    return expenses.reduce((sum, e) => sum + e.amount, 0);
  }, [expenses]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const handleAddExpense = () => {
    setSelectedExpense(null);
    setIsModalOpen(true);
  };

  const handleEditExpense = (expense: Expense) => {
    setSelectedExpense(expense);
    setIsModalOpen(true);
  };

  const handleModalSuccess = async () => {
    if (currentProjectId) {
      await loadExpenses(currentProjectId);
    }
    setSelectedExpense(null);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this expense?')) return;

    try {
      const { error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setExpenses(expenses.filter(e => e.id !== id));
      toast({
        title: "Expense deleted",
        description: "The expense has been removed successfully.",
      });
    } catch (err: any) {
      toast({
        title: "Error",
        description: err?.message || "Failed to delete expense. Please try again.",
        variant: "destructive",
      });
    }
  };

  if (!currentProjectId && !loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-2">No Project Selected</h2>
          <p className="text-muted-foreground">
            Please select a project from the dropdown to view expenses.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-8 bg-[#fafafa] min-h-screen">
      <div className="w-full max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Expenses</h1>
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline"
              disabled={expenses.length === 0}
              className="h-[35px] !rounded-[5px] border-gray-300 text-gray-700 hover:bg-gray-50 shadow-none hover:shadow-none"
            >
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
            <Button
              onClick={handleAddExpense}
              className="h-[35px] !rounded-[5px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white shadow-none hover:shadow-none"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Expense
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-[#2563eb]" />
          </div>
        ) : (
          <>
            <Card className="bg-white shadow-sm border-gray-200">
              <CardContent className="pt-6 pb-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600 mb-2">Total Expenses</p>
                    <p className="text-4xl font-bold text-[#dc2626]">
                      {formatCurrency(totalExpenses)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-600 mb-2">Count</p>
                    <p className="text-4xl font-bold text-gray-900">
                      {expenses.length}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white shadow-sm border-gray-200">
              <CardHeader className="border-b border-gray-100">
                <CardTitle className="text-xl font-bold text-gray-900">All Expenses</CardTitle>
              </CardHeader>
              <CardContent className="pt-6">
                {expenses.length === 0 ? (
                  <div className="text-center py-16">
                    <p className="text-gray-500 mb-6 text-base">
                      No expenses yet. Add your first expense to get started.
                    </p>
                    <Button
                      onClick={handleAddExpense}
                      className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white shadow-sm"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Add First Expense
                    </Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-3 px-4 text-sm font-semibold">Date</th>
                          <th className="text-left py-3 px-4 text-sm font-semibold">Name</th>
                          <th className="text-left py-3 px-4 text-sm font-semibold">Category</th>
                          <th className="text-right py-3 px-4 text-sm font-semibold">Amount</th>
                          <th className="text-right py-3 px-4 text-sm font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {expenses.map((expense) => {
                          const category = categories.find((c) => c.id === expense.category_id);

                          return (
                            <tr key={expense.id} className="border-b hover:bg-muted/50 relative">
                              <td className="py-3 px-4 text-sm text-muted-foreground">
                                {formatDate(expense.date)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center space-x-2">
                                  <span className="text-sm font-medium">{expense.name}</span>
                                  {expense.reference_link && (
                                    <a
                                      href={expense.reference_link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-primary hover:text-primary/80"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>
                                {expense.notes && (
                                  <p className="text-xs text-muted-foreground mt-1">{expense.notes}</p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                {category && (
                                  <span
                                    className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium"
                                    style={{
                                      backgroundColor: `${category.color}20`,
                                      color: category.color,
                                    }}
                                  >
                                    {category.name}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-sm font-medium text-right text-red-600">
                                {formatCurrency(expense.amount)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleEditExpense(expense)}
                                    className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent hover:text-accent-foreground transition-colors"
                                    aria-label="Edit expense"
                                  >
                                    <Edit2 className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(expense.id)}
                                    className="inline-flex items-center justify-center h-8 w-8 rounded-md text-destructive hover:bg-accent hover:text-destructive transition-colors"
                                    aria-label="Delete expense"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <ExpenseModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedExpense(null);
        }}
        onSuccess={handleModalSuccess}
        projectId={currentProjectId}
        expense={selectedExpense}
      />
    </div>
  );
}
