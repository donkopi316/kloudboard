"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Loader2 } from "lucide-react";
import { Board } from "@/lib/types/video.types";

interface EditBoardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  board: Board;
  onSuccess: () => void;
}

export function EditBoardModal({
  open,
  onOpenChange,
  projectId,
  board,
  onSuccess,
}: EditBoardModalProps) {
  const supabase = createClient();
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description || "");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  // Reset form when board changes
  useEffect(() => {
    setName(board.name);
    setDescription(board.description || "");
  }, [board]);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const accessToken = session?.access_token;
    if (!accessToken) return {};

    return { Authorization: `Bearer ${accessToken}` };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Board name is required",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const authHeaders = await getAuthHeaders();
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:5000/api';

      const res = await fetch(`${baseUrl}/projects/${projectId}/boards/${board.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      });

      if (res.ok) {
        toast({
          title: "Success",
          description: "Board updated",
        });
        onOpenChange(false);
        onSuccess();
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to update board",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update board",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>Edit Board</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-2">
            <Label htmlFor="boardName" className="text-sm font-medium">
              Board Name
            </Label>
            <Input
              id="boardName"
              placeholder="e.g., Sprint 1, Marketing, Q1 Projects"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              autoFocus
              className="bg-input h-10"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="boardDescription" className="text-sm font-medium">
              Description
              <span className="text-gray-400 font-normal ml-1">(optional)</span>
            </Label>
            <Textarea
              id="boardDescription"
              placeholder="What is this board for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={loading}
              className="bg-input min-h-[80px] resize-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !name.trim()}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
