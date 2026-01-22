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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Settings } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ManagePaymentSourcesModal } from "@/components/manage-payment-sources-modal";
import { useAuth } from "@/contexts/auth-context";

interface AddPaymentSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'income' | 'expense';
  onAdd: (source: { id: string; name: string }) => void;
  paymentSources: Array<{ id: string; name: string }>;
  onUpdate: () => void;
}

export function AddPaymentSourceModal({ isOpen, onClose, type, onAdd, paymentSources, onUpdate }: AddPaymentSourceModalProps) {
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

      const { data: newSource, error } = await supabase
        .from('payment_sources')
        .insert({
          user_id: userId,
          name: name.trim(),
          type: type,
        })
        .select()
        .single();

      if (error) throw error;

      if (newSource) {
        onAdd(newSource);
        toast({
          title: "Payment source added",
          description: `${name} has been added to your payment sources.`,
        });
        setName("");
        onClose();
      }
    } catch (error: any) {
      console.error('Error creating payment source:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to add payment source.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="h-[300px] w-[600px] max-w-none bg-[#ffffff] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-gray-900">
            Add Payment Source
          </DialogTitle>
          <DialogDescription className="text-base text-gray-600">
            Create a new payment source to track your transactions
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="source_name" className="text-base font-semibold text-gray-900">
              Payment Source Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="source_name"
              placeholder="e.g., PayPal, Revolut, Credit Card"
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
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gray-50 text-gray-700 text-base font-normal px-4 py-2 border border-gray-200 shadow-sm hover:bg-gray-100 transition-all duration-200 disabled:pointer-events-none disabled:opacity-50"
            >
              <Settings className="h-4 w-4" />
              Manage Sources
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
                Add Payment Source
              </button>
            </div>
          </div>
        </form>
      </DialogContent>

      <ManagePaymentSourcesModal
        isOpen={showManageModal}
        onClose={() => setShowManageModal(false)}
        type={type}
        onUpdate={onUpdate}
      />
    </Dialog>
  );
}
