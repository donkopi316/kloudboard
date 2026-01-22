"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Settings } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ManageCategoriesModal } from "@/components/manage-categories-modal";
import { useAuth } from "@/contexts/auth-context";

interface AddCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'income' | 'expense';
  projectId: string;
  onAdd: (category: { id: string; name: string; color: string }) => void;
  onUpdate?: () => void;
}

export function AddCategoryModal({ isOpen, onClose, type, projectId, onAdd, onUpdate }: AddCategoryModalProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const supabase = createClient();
  const { toast } = useToast();
  const { user } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    try {
      const userId = user?.id ?? user?.user?.id;
      if (!userId) throw new Error("Not authenticated");

      const colors = type === 'income' 
        ? ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#14B8A6', '#EC4899']
        : ['#3B82F6', '#8B5CF6', '#10B981', '#F59E0B', '#EF4444', '#6366F1', '#EC4899', '#14B8A6'];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];

      const { data: newCategory, error } = await supabase
        .from('categories')
        .insert({
          user_id: userId,
          project_id: projectId,
          name: name.trim(),
          type: type,
          color: randomColor,
        })
        .select()
        .single();

      if (error) throw error;

      if (newCategory) {
        onAdd(newCategory);
        toast({
          title: "Category created",
          description: `${name} has been added to your ${type} categories.`,
        });
        setName("");
        onClose();
      }
    } catch (error: any) {
      console.error('Error creating category:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to create category.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[600px] h-[300px] bg-white p-5">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-gray-900">
            Add {type === 'income' ? 'Income' : 'Expense'} Category
          </DialogTitle>
          <DialogDescription className="text-base text-gray-600">
            Create a new category to organize your {type === 'income' ? 'income' : 'expenses'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="category_name" className="text-base font-semibold text-gray-900">
              Category Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="category_name"
              placeholder={type === 'income' ? 'e.g., Ad Revenue, Sponsorships' : 'e.g., Software, Equipment'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
              className="h-11 border-gray-300 rounded-lg placeholder:text-gray-400 placeholder:italic"
            />
          </div>

          <div className="flex justify-between pt-4">
            <button
              type="button"
              onClick={() => setShowManageModal(true)}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white text-gray-600 text-base font-normal px-4 py-2 border-0 shadow-sm hover:bg-gray-50 transition-all duration-200 disabled:pointer-events-none disabled:opacity-50"
            >
              <Settings className="h-4 w-4" />
              Manage Categories
            </button>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-white text-gray-600 text-base font-normal px-4 py-2 border-0 hover:bg-gray-50 transition-all duration-200 disabled:pointer-events-none disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading || !name.trim()}
                className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-white text-base font-semibold px-5 py-2.5 border-0 shadow-sm transition-all duration-200 ${
                  loading || !name.trim()
                    ? "bg-[#8dadf2] cursor-not-allowed"
                    : "bg-[#2463EB] hover:bg-[#3B82F6] hover:shadow-md active:bg-[#1D4ED8] active:scale-[0.98]"
                }`}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Add Category
              </button>
            </div>
          </div>
        </form>
      </DialogContent>

      <ManageCategoriesModal
        isOpen={showManageModal}
        onClose={() => setShowManageModal(false)}
        type={type}
        projectId={projectId}
        onUpdate={() => {
          if (onUpdate) onUpdate();
        }}
      />
    </Dialog>
  );
}
