"use client";

import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HandCoins, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch } from "@/lib/api-client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getUserInitials } from "@/lib/utils/user";

interface ProjectMember {
  user_id: string;
  email: string;
  full_name: string | null;
  avatar_url?: string | null;
}

const payoutSchema = z.object({
  member_id: z.string().min(1, "Select a team member"),
  amount: z.string().min(1, "Amount is required").refine(v => !isNaN(Number(v)) && Number(v) > 0, "Must be a positive number"),
  reason: z.string().min(1, "Reason is required"),
});

type PayoutFormValues = z.infer<typeof payoutSchema>;

export interface PayoutFormData {
  name: string;
  email: string;
  member_id: string;
  amount: string;
  reason: string;
}

interface AddPayoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: PayoutFormData) => void | Promise<void>;
  projectId: string;
  currentUserId?: string;
}

export function AddPayoutModal({ isOpen, onClose, onSubmit, projectId, currentUserId }: AddPayoutModalProps) {
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutSchema),
    defaultValues: { member_id: "", amount: "", reason: "" },
  });

  useEffect(() => {
    if (!isOpen || !projectId) return;

    const loadMembers = async () => {
      setLoadingMembers(true);
      try {
        const response = await apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" });
        if (response.ok) {
          const data = await response.json();
          const raw = (data?.data?.members ?? data?.members ?? data ?? []) as ProjectMember[];
          setMembers(Array.isArray(raw) ? raw.filter(m => !!m.user_id && !!m.email && m.user_id !== currentUserId) : []);
        }
      } catch (error) {
        console.error("Error loading project members:", error);
      } finally {
        setLoadingMembers(false);
      }
    };

    loadMembers();
  }, [isOpen, projectId]);

  const handleClose = () => {
    form.reset();
    onClose();
  };

  const handleSubmit = async (data: PayoutFormValues) => {
    const member = members.find(m => m.user_id === data.member_id);
    const payload: PayoutFormData = {
      name: member?.full_name || member?.email || "",
      email: member?.email || "",
      member_id: data.member_id,
      amount: data.amount,
      reason: data.reason,
    };
    setSubmitting(true);
    try {
      await Promise.resolve(onSubmit(payload));
      form.reset();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Add Payout</DialogTitle>
        <DialogDescription className="sr-only">Create a payout for a team member.</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <HandCoins className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">Add Payout</h2>
            <p className="text-sm text-gray-500">Create a payout for a team member</p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <div className="px-5 py-4 space-y-4">
            <Controller
              name="member_id"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">Team Member</FieldLabel>
                  {loadingMembers ? (
                    <div className="flex items-center gap-2 h-10 px-3.5 rounded-lg border border-[#E4E7EB] bg-white text-sm text-muted-foreground">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading members...
                    </div>
                  ) : (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id={field.name} aria-invalid={fieldState.invalid}>
                        <SelectValue placeholder="Select a team member" />
                      </SelectTrigger>
                      <SelectContent>
                        {members.length === 0 ? (
                          <div className="px-3 py-2 text-sm text-muted-foreground">No members found</div>
                        ) : (
                          members.map((member) => (
                            <SelectItem key={member.user_id} value={member.user_id}>
                              <div className="flex items-center gap-2">
                                <Avatar className="h-5 w-5 shrink-0">
                                  <AvatarImage src={member.avatar_url || undefined} />
                                  <AvatarFallback className="text-[9px] font-medium bg-gray-100 text-gray-600">
                                    {getUserInitials(member.full_name || member.email)}
                                  </AvatarFallback>
                                </Avatar>
                                <span>{member.full_name || member.email}</span>
                                {member.full_name && (
                                  <span className="text-muted-foreground text-xs">{member.email}</span>
                                )}
                              </div>
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  )}
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              name="amount"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">Amount ($)</FieldLabel>
                  <Input {...field} id={field.name} type="number" step="0.01" min="0" placeholder="0" aria-invalid={fieldState.invalid} />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
            <Controller
              name="reason"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name} className="text-xs text-muted-foreground">Reason</FieldLabel>
                  <Input {...field} id={field.name} placeholder="e.g. Holiday bonus, performance bonus" aria-invalid={fieldState.invalid} />
                  {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                </Field>
              )}
            />
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-gray-900 hover:bg-gray-800 text-white" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Add Payout
                </>
              ) : (
                "Add Payout"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}