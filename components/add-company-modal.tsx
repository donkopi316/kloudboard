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
import { ManageCompaniesModal } from "@/components/manage-companies-modal";
import { useAuth } from "@/contexts/auth-context";

interface AddCompanyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (company: { id: string; name: string }) => void;
}

export function AddCompanyModal({ isOpen, onClose, onAdd }: AddCompanyModalProps) {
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
      if (!user) throw new Error("Not authenticated");

      const { data: newCompany, error } = await supabase
        .from('companies')
        .insert({
          user_id: user.user.id,
          name: name.trim(),
        })
        .select()
        .single();

      if (error) throw error;

      if (newCompany) {
        onAdd(newCompany);
        toast({
          title: "Company added",
          description: `${name} has been added to your companies.`,
        });
        setName("");
        onClose();
      }
    } catch (error: any) {
      console.error('Error creating company:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to add company.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add Company</DialogTitle>
          <DialogDescription>
            Add a new company or sponsor to your list
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="company_name">
              Company Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="company_name"
              placeholder="e.g., Acme Inc, TechCorp"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="flex justify-between pt-4">
            <Button 
              type="button" 
              variant="ghost" 
              onClick={() => setShowManageModal(true)}
              disabled={loading}
            >
              <Settings className="mr-2 h-4 w-4" />
              Manage Companies
            </Button>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={onClose} disabled={loading}>
                Cancel
              </Button>
              <Button type="submit" disabled={loading || !name.trim()}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add Company
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>

      <ManageCompaniesModal
        isOpen={showManageModal}
        onClose={() => setShowManageModal(false)}
        onUpdate={() => {}}
      />
    </Dialog>
  );
}
