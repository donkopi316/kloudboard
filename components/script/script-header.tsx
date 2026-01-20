"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Database } from "@/lib/types/database.types";

type Script = Database["public"]["Tables"]["scripts"]["Row"];

interface ScriptHeaderProps {
  script: Script;
  projectId: string;
}

const statusLabels = {
  draft: "Draft",
  in_progress: "In Progress",
  completed: "Completed",
};

export function ScriptHeader({ script, projectId }: ScriptHeaderProps) {
  const router = useRouter();
  const { toast } = useToast();
  const supabase = createClient();

  const handleStatusChange = async (status: Script["status"]) => {
    try {
      const { error } = await supabase
        .from("scripts")
        .update({ status })
        .eq("id", script.id);

      if (error) throw error;

      toast({
        title: "Status updated",
        description: `Script marked as ${statusLabels[status]}`,
      });

      router.refresh();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  return (
    <div className="border-b bg-background sticky top-0 z-10">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/project/${projectId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold">{script.title}</h1>
              <p className="text-sm text-muted-foreground">
                Last updated {new Date(script.updated_at).toLocaleString()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Select
              value={script.status}
              onValueChange={(value) =>
                handleStatusChange(value as Script["status"])
              }
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  );
}
