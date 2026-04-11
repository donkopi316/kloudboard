"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PLAN_LIMITS } from "@/lib/pricing";
import {
  getIndependentProjectCreationEligibility,
  INDEPENDENT_PROJECT_FORBIDDEN_DESCRIPTION,
  INDEPENDENT_PROJECT_FORBIDDEN_TITLE,
} from "@/lib/project-creation-eligibility";
import { useSubscription } from "@/hooks/use-subscription";
import posthog from "posthog-js";

interface CreateProjectDialogProps {
  children: React.ReactNode;
}

export function CreateProjectDialog({ children }: CreateProjectDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();
  const { isSubscribed } = useSubscription();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) throw new Error("Not authenticated");

      const eligibility = await getIndependentProjectCreationEligibility(supabase, user.id);
      if (!eligibility.allowed) {
        if (eligibility.reason === "member_only") {
          toast({
            title: INDEPENDENT_PROJECT_FORBIDDEN_TITLE,
            description: INDEPENDENT_PROJECT_FORBIDDEN_DESCRIPTION,
            variant: "destructive",
          });
        } else {
          toast({
            title: "Error",
            description: eligibility.message ?? "Could not verify workspace permissions.",
            variant: "destructive",
          });
        }
        setLoading(false);
        return;
      }

      // Enforce free plan project limit (Pro = unlimited)
      if (!isSubscribed) {
        const { count, error: countError } = await supabase
          .from("projects")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id);

        if (!countError && count !== null && count >= PLAN_LIMITS.free.projects) {
          toast({
            title: "Project limit reached",
            description: `Free plan allows ${PLAN_LIMITS.free.projects} projects. Upgrade to Pro for unlimited projects.`,
            variant: "destructive",
          });
          setLoading(false);
          return;
        }
      }

      const { data, error } = await supabase
        .from("projects")
        .insert({
          user_id: user.id,
          name,
          description,
          payout_mode: "accrual",
        })
        .select()
        .single();

      if (error) throw error;

      // So backend stages API recognizes the creator (project_members + projects.user_id).
      // DB only allows role_tier in ('admin', 'freelancer', 'guest') — project creator gets 'admin'.
      const { error: memberError } = await supabase
        .from("project_members")
        .insert({
          project_id: data.id,
          user_id: user.id,
          role: "Owner",
          role_tier: "admin",
        });

      if (memberError) throw memberError;

      posthog.capture("project_created", {
        project_id: data.id,
        has_description: !!description,
        source: "create_project_dialog",
      });

      toast({
        title: "Project created",
        description: "Your new YouTube channel project is ready!",
      });

      setOpen(false);
      setName("");
      setDescription("");
      router.refresh();
      router.push(`/project/${data.id}`);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
            <DialogDescription>
              Set up a new YouTube channel project to start writing scripts
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Channel Name</Label>
              <Input
                id="name"
                placeholder="My YouTube Channel"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Textarea
                id="description"
                placeholder="Brief description of your channel..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={loading}>
              {loading ? "Creating..." : "Create Project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
