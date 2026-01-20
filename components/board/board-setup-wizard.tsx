"use client";

import { useState } from "react";
import { Layout, Plus, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { createClient } from "@/lib/supabase/client";

interface BoardSetupWizardProps {
  projectId: string;
  onColumnsCreated: () => void;
}

const PRESETS = [
  { name: "To Do", color: "#6366f1" },
  { name: "In Progress", color: "#f59e0b" },
  { name: "Review", color: "#8b5cf6" },
  { name: "Done", color: "#10b981" },
];

const COLOR_OPTIONS = [
  "#6366f1", 
  "#8b5cf6", 
  "#ec4899",
  "#ef4444",
  "#f59e0b",
  "#10b981",
  "#06b6d4",
  "#3b82f6",
];

interface AddedColumn {
  name: string;
  color: string;
}

export function BoardSetupWizard({
  projectId,
  onColumnsCreated,
}: BoardSetupWizardProps) {
  const [addedColumns, setAddedColumns] = useState<AddedColumn[]>([]);
  const [customName, setCustomName] = useState("");
  const [customColor, setCustomColor] = useState("#8B5CF6");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const addColumn = async (name: string, color: string) => {
    if (addedColumns.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast({
        title: "Already added",
        description: `"${name}" is already in your workflow`,
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session) {
        toast({
          title: "Authentication Error",
          description: "Please log in again to continue",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      const res = await fetch(
        `http://localhost:5000/api/projects/${projectId}/stages`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ name, color }),
        }
      );

      if (res.ok) {
        setAddedColumns((prev) => [...prev, { name, color }]);
        setCustomName("");
        onColumnsCreated();
        toast({
          title: "Success",
          description: `"${name}" column added`,
        });
      } else if (res.status === 401) {
        const { error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError) {
          toast({
            title: "Session Expired",
            description: "Please log in again",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Session Refreshed",
            description: "Please try again",
          });
        }
      } else {
        const error = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: error.message || "Failed to add column",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error adding column:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to add column",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const removeColumn = async (name: string) => {
    setAddedColumns((prev) => prev.filter((c) => c.name !== name));
  };

  const handleAddCustom = () => {
    if (!customName.trim()) return;
    addColumn(customName.trim(), customColor);
  };

  const isPresetAdded = (presetName: string) =>
    addedColumns.some((c) => c.name.toLowerCase() === presetName.toLowerCase());

  return (
    <div
      className="w-full h-full flex items-center justify-center p-8"
      style={{ paddingBottom: "10vh" }}
    >
      <div className="max-w-xl w-full">
        <div className="text-center mb-8">
          <div className="h-16 w-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Layout className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            Set up your workflow
          </h2>
          <p className="text-gray-600">Add columns to organize your tasks</p>
        </div>

        <div className="mb-6">
          <p className="text-sm text-gray-500 mb-3 text-center">Quick add:</p>
          <div className="flex flex-wrap justify-center gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                onClick={() => addColumn(preset.name, preset.color)}
                disabled={loading || isPresetAdded(preset.name)}
                className={`inline-flex items-center px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                  isPresetAdded(preset.name)
                    ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                    : "bg-white border border-gray-200 text-gray-700 hover:border-gray-300 hover:shadow-sm"
                }`}
              >
                <span
                  className="w-3 h-3 rounded-full mr-2"
                  style={{ backgroundColor: preset.color }}
                />
                {preset.name}
                {isPresetAdded(preset.name) && (
                  <Check className="w-4 h-4 ml-2 text-green-500" />
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200" />
          </div>
          <div className="relative flex justify-center">
            <span className="bg-[#f8f9fa] px-3 text-sm text-[#888888]">
              or add custom
            </span>
          </div>
        </div>

        <div className="flex gap-2 mb-6">
          <div className="flex-1 flex gap-2">
            <Input
              placeholder="Column name..."
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddCustom()}
              className="flex-1 border-[#E0E7ED] placeholder:text-[#6B7280]"
            />
            <div className="relative">
              <input
                type="color"
                value={customColor}
                onChange={(e) => setCustomColor(e.target.value)}
                className="w-10 h-10 rounded-lg border border-[#E0E7ED] cursor-pointer"
                style={{ padding: 0 }}
              />
            </div>
          </div>
          <Button
            onClick={handleAddCustom}
            disabled={loading || !customName.trim()}
            className={`rounded-lg border border-[#E0E7ED] text-white disabled:opacity-50 disabled:cursor-not-allowed ${
              customName.trim()
                ? "bg-[#2463eb] hover:bg-[#4a7cf5] active:bg-[#1d4ed8]"
                : "bg-[#8eadf2] hover:bg-[#7a9de8] active:bg-[#6b8dde]"
            }`}
          >
            <Plus className="w-4 h-4 mr-1 text-white" />
            Add
          </Button>
        </div>

        {addedColumns.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-sm text-gray-500 mb-3">Your workflow:</p>
            <div className="flex flex-wrap gap-2">
              {addedColumns.map((col, idx) => (
                <div
                  key={col.name}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full mr-2"
                    style={{ backgroundColor: col.color }}
                  />
                  <span className="text-sm font-medium text-gray-700">
                    {col.name}
                  </span>
                  {idx < addedColumns.length - 1 && (
                    <span className="ml-2 text-gray-300">→</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {addedColumns.length === 0 && (
          <p className="text-center text-sm text-[#6B7280] mt-4">
            Click a preset or type your own column name to get started
          </p>
        )}
      </div>
    </div>
  );
}
