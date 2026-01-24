"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Plus, Edit2, Trash2, Download, ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { IncomeModal } from "@/components/income-modal";
import { User } from "@supabase/supabase-js";
import { useAuth } from "@/contexts/auth-context";

interface Income {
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
  client_name?: string;
  income_type?: string;
  project_id: string;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}

export default function IncomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [currentProjectId, setCurrentProjectId] = useState<string>("");
  const [income, setIncome] = useState<Income[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedIncome, setSelectedIncome] = useState<Income | null>(null);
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
      
      if (!permissions.can_view_income) {
        toast({
          title: "Access Denied",
          description: "You don't have permission to view income",
          variant: "destructive",
        });
        router.push("/dashboard");
      }
    }
  }, [permissions, permissionsLoading, currentProjectId, router, toast]);

  const loadIncome = useCallback(async (projectId: string) => {
    const { data, error } = await supabase
      .from("income")
      .select("*")
      .eq("project_id", projectId)
      .order("date", { ascending: false });

    if (error) {
      console.error("Error loading income:", error);
      toast({
        title: "Error",
        description: "Failed to load income. Please try again.",
        variant: "destructive",
      });
      return;
    }

    setIncome(data || []);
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
        .eq("type", "income");

      setCategories(categoriesData || []);

      if (initialProjectId) {
        await loadIncome(initialProjectId);
      }

      setLoading(false);
    }

    if (authUser) {
      loadData();
    }
  }, [authUser, router, supabase, toast, loadIncome]);

  useEffect(() => {
    const handleProjectChange = async (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      const newProjectId = customEvent.detail;
      setCurrentProjectId(newProjectId);
      await loadIncome(newProjectId);
    };

    window.addEventListener("projectChange", handleProjectChange);
    return () => {
      window.removeEventListener("projectChange", handleProjectChange);
    };
  }, [loadIncome]);

  const totalIncome = useMemo(() => {
    return income.reduce((sum, i) => sum + i.amount, 0);
  }, [income]);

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

  const handleAddIncome = () => {
    setSelectedIncome(null);
    setIsModalOpen(true);
  };

  const handleEditIncome = (incomeItem: Income) => {
    setSelectedIncome(incomeItem);
    setIsModalOpen(true);
  };

  const handleModalSuccess = async () => {
    if (currentProjectId) {
      await loadIncome(currentProjectId);
    }
    setSelectedIncome(null);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this income entry?')) return;
    
    try {
      const { error } = await supabase
        .from('income')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      
      setIncome(income.filter(i => i.id !== id));
      toast({
        title: "Income deleted",
        description: "The income entry has been removed successfully.",
      });
    } catch (err: any) {
      toast({
        title: "Error",
        description: err?.message || "Failed to delete income. Please try again.",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-[#2563eb]" />
      </div>
    );
  }

  if (!currentProjectId) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-2">No Project Selected</h2>
          <p className="text-muted-foreground">
            Please select a project from the dropdown to view income.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-full bg-white">
      <div className="max-w-7xl mx-auto px-8 py-8">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-4xl font-bold text-gray-900">Income</h1>
          <div className="flex gap-3">
            <Button 
              variant="outline" 
              disabled={income.length === 0}
              className="h-[35px] !rounded-[5px] text-gray-600 border-gray-300 hover:bg-gray-50 shadow-none hover:shadow-none"
            >
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
            <Button 
              onClick={handleAddIncome}
              className="h-[35px] !rounded-[5px] bg-blue-600 hover:bg-blue-700 text-white shadow-none hover:shadow-none"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Income
            </Button>
          </div>
        </div>

        <Card className="mb-6 border-gray-200 shadow-sm !rounded-[5px]">
          <CardContent className="pt-6 pb-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 mb-2">Total Income</p>
                <p className="text-4xl font-bold text-green-600">
                  {formatCurrency(totalIncome)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium text-gray-500 mb-2">Count</p>
                <p className="text-4xl font-bold text-gray-900">
                  {income.length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-200 shadow-sm !rounded-[5px]">
          <CardHeader className="border-b border-gray-200">
            <CardTitle className="text-xl font-semibold text-gray-900">All Income</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {income.length === 0 ? (
              <div className="text-center py-20">
                <p className="text-gray-500 mb-6 text-base">
                  No income entries yet. Add your first income to get started.
                </p>
                <Button 
                  onClick={handleAddIncome}
                  className="h-[35px] !rounded-[5px] bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add First Income
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">Date</th>
                      <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">Name</th>
                      <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">Category</th>
                      <th className="text-right py-4 px-6 text-sm font-semibold text-gray-700">Amount</th>
                      <th className="text-right py-4 px-6 text-sm font-semibold text-gray-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    {income.map((incomeItem) => {
                      const category = categories.find((c) => c.id === incomeItem.category_id);
                      
                      return (
                        <tr key={incomeItem.id} className="border-b border-gray-200 hover:bg-gray-50 transition-colors">
                          <td className="py-4 px-6 text-sm text-gray-600">
                            {formatDate(incomeItem.date)}
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-gray-900">{incomeItem.name}</span>
                              {incomeItem.reference_link && (
                                <a
                                  href={incomeItem.reference_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-blue-600 hover:text-blue-700"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                            {incomeItem.notes && (
                              <p className="text-xs text-gray-500 mt-1">{incomeItem.notes}</p>
                            )}
                            {incomeItem.client_name && (
                              <p className="text-xs text-gray-500 mt-1">Client: {incomeItem.client_name}</p>
                            )}
                          </td>
                          <td className="py-4 px-6">
                            {category && (
                              <span
                                className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium"
                                style={{
                                  backgroundColor: `${category.color}20`,
                                  color: category.color,
                                }}
                              >
                                {category.name}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6 text-sm font-semibold text-right text-green-600">
                            {formatCurrency(incomeItem.amount)}
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                                onClick={() => handleEditIncome(incomeItem)}
                                aria-label="Edit income"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                                onClick={() => handleDelete(incomeItem.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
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
      </div>

      <IncomeModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedIncome(null);
        }}
        onSuccess={handleModalSuccess}
        projectId={currentProjectId}
        income={selectedIncome}
      />
    </div>
  );
}
