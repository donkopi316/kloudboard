"use client";

import { useState, useRef, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X } from "lucide-react";

interface NewColumnInlineProps {
  projectId: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function NewColumnInline({
  projectId,
  onSuccess,
  onCancel,
}: NewColumnInlineProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const supabase = createClient();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const accessToken = session?.access_token;
    if (!accessToken) return {};

    return { Authorization: `Bearer ${accessToken}` };
  };

  const handleSubmit = async () => {
    if (!name.trim() || loading) return;

    setLoading(true);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await apiFetch(`/api/projects/${projectId}/stages`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
          name: name.trim(),
          color: "#6B7280",
        }),
      });

      if (res.ok) {
        setName("");
        onSuccess();
      } else {
        const error = await res.json();
        toast({
          title: "Error",
          description: error.error || "Failed to create column",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create column",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === "Escape") {
      onCancel();
    }
  };

  return (
    <div className="w-72 flex-shrink-0">
      {/* Column placeholder frame */}
      <div className="border-2 border-dashed border-gray-200 rounded-xl p-4 min-h-[300px] bg-gray-50/50">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm font-medium text-gray-700">New column</span>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 text-gray-400 hover:text-gray-600 rounded"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Input */}
        <Input
          ref={inputRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Column name..."
          disabled={loading}
          className="mb-4 bg-white"
        />

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button
            onClick={handleSubmit}
            disabled={!name.trim() || loading}
            size="sm"
            variant="outline"
          >
            {loading ? "Adding..." : "Add"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
