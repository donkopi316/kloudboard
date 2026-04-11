"use client";

import { useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, FileText } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CreateDocumentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  parentId?: string | null;
  onDocumentCreated?: (fileId: string) => void;
}

export function CreateDocumentModal({
  open,
  onOpenChange,
  projectId,
  parentId,
  onDocumentCreated,
}: CreateDocumentModalProps) {
  const [documentName, setDocumentName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const { toast } = useToast();

  const handleCreate = async () => {
    if (!projectId) {
      toast({
        title: "Error",
        description: "Project ID is required",
        variant: "destructive",
      });
      return;
    }

    const name = documentName.trim() || "Untitled document";

    setIsCreating(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/drive/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          type: "doc",
          parentId: parentId || null,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.message || err.error || "Failed to create document");
      }

      const data = await response.json();

      toast({
        title: "Document created",
        description: `"${name}" has been created`,
      });

      setDocumentName("");
      onOpenChange(false);
      onDocumentCreated?.(data.id);
    } catch (error) {
      console.error("Error creating document:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create document",
        variant: "destructive",
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">New Document</DialogTitle>
        <DialogDescription className="sr-only">Create a new rich text document</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
            <FileText className="h-4 w-4 text-blue-500" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-900">New Document</h2>
            <p className="text-sm text-gray-500">Create a rich text document</p>
          </div>
        </div>

        {/* Content */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCreate();
          }}
        >
          <div className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="document-name" className="text-xs text-muted-foreground">
                Document name
              </label>
              <Input
                id="document-name"
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                placeholder="Untitled document"
                autoFocus
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)} disabled={isCreating}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isCreating} className="bg-gray-900 text-white hover:bg-gray-800">
              {isCreating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
