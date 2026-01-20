"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Trash2, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ManagePaymentSourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'income' | 'expense';
  onUpdate: () => void;
}

export function ManagePaymentSourcesModal({ 
  isOpen, 
  onClose, 
  type,
  onUpdate 
}: ManagePaymentSourcesModalProps) {
  const [paymentSources, setPaymentSources] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const supabase = createClient();
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen) {
      loadPaymentSources();
    }
  }, [isOpen, type]);

  const loadPaymentSources = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("payment_sources")
      .select("id, name")
      .eq("type", type)
      .order("name");

    setPaymentSources(data || []);
    setLoading(false);
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"? This action cannot be undone.`)) return;

    setDeletingId(id);
    try {
      const { error } = await supabase
        .from("payment_sources")
        .delete()
        .eq("id", id);

      if (error) throw error;

      setPaymentSources(paymentSources.filter(s => s.id !== id));
      toast({
        title: "Payment source deleted",
        description: `${name} has been removed.`,
      });
      onUpdate();
    } catch (error: any) {
      console.error('Error deleting payment source:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to delete payment source.",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <DialogTitle>Manage Payment Sources</DialogTitle>
          <DialogDescription>
            View and delete your payment sources
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 max-h-[400px] overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : paymentSources.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No payment sources yet
            </div>
          ) : (
            paymentSources.map((source) => (
              <div
                key={source.id}
                className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50"
              >
                <span className="font-medium">{source.name}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(source.id, source.name)}
                  disabled={deletingId === source.id}
                  className="text-gray-600 hover:text-red-600"
                >
                  {deletingId === source.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </Button>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end pt-4">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
