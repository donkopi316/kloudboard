"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import {
  ChevronDown,
  ArrowRight,
  Plus,
  Tag,
  LayoutList,
  Loader2,
  Check,
  CircleCheck,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import type { ColumnMapping, LabelMapping } from "@/lib/csv/types";
import type { ParsedBoard } from "@/lib/csv/types";
import { MAPPING_VALUES, DONE_COLUMN_PATTERNS } from "@/lib/csv/types";

const LABEL_COLORS = [
  "#3B82F6", "#EF4444", "#10B981", "#F59E0B", "#8B5CF6",
  "#EC4899", "#6366F1", "#14B8A6", "#F97316", "#06B6D4",
];

interface ImportMappingStepProps {
  columnMappings: ColumnMapping[];
  onColumnMappingsChange: (mappings: ColumnMapping[]) => void;
  labelMappings: LabelMapping[];
  onLabelMappingsChange: (mappings: LabelMapping[]) => void;
  existingLabels: { id: string; name: string; color: string }[];
  loading?: boolean;
}

export function ImportMappingStep({
  columnMappings,
  onColumnMappingsChange,
  labelMappings,
  onLabelMappingsChange,
  existingLabels,
  loading,
}: ImportMappingStepProps) {
  const [columnsOpen, setColumnsOpen] = useState(true);
  const [labelsOpen, setLabelsOpen] = useState(true);

  const hasLabels = labelMappings.length > 0;

  const updateColumnMapping = (index: number, update: Partial<ColumnMapping>) => {
    const next = [...columnMappings];
    // If setting isDoneColumn, clear it from all others first
    if (update.isDoneColumn) {
      for (let i = 0; i < next.length; i++) {
        if (i !== index) next[i] = { ...next[i], isDoneColumn: false };
      }
    }
    next[index] = { ...next[index], ...update };
    onColumnMappingsChange(next);
  };

  const updateLabelMapping = (index: number, update: Partial<LabelMapping>) => {
    const next = [...labelMappings];
    next[index] = { ...next[index], ...update };
    onLabelMappingsChange(next);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      </div>
    );
  }

  // Summary counts
  const includedCols = columnMappings.filter((m) => m.included).length;
  const skippedCols = columnMappings.length - includedCols;
  const doneCol = columnMappings.find((m) => m.isDoneColumn);
  const newLabels = labelMappings.filter((m) => m.action === "create").length;
  const mappedLabels = labelMappings.filter((m) => m.action === "map").length;

  const summaryParts: string[] = [];
  if (includedCols > 0) summaryParts.push(`${includedCols} column${includedCols !== 1 ? "s" : ""} included`);
  if (skippedCols > 0) summaryParts.push(`${skippedCols} skipped`);
  if (doneCol) summaryParts.push(`"${doneCol.importedName}" = completed cards`);
  if (newLabels > 0) summaryParts.push(`${newLabels} new label${newLabels !== 1 ? "s" : ""}`);
  if (mappedLabels > 0) summaryParts.push(`${mappedLabels} mapped label${mappedLabels !== 1 ? "s" : ""}`);

  return (
    <div className="space-y-3">
      {/* Columns section */}
      <Collapsible open={columnsOpen} onOpenChange={setColumnsOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 w-full text-left py-1.5">
          <LayoutList className="h-3.5 w-3.5 text-gray-400" />
          <span className="text-xs font-medium text-gray-500 flex-1">
            Columns ({columnMappings.length})
          </span>
          <ChevronDown className={`h-3.5 w-3.5 text-gray-400 transition-transform ${columnsOpen ? "" : "-rotate-90"}`} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <p className="text-[11px] text-gray-400 mt-1 mb-2">
            Choose which columns to import. If your previous workspace had a column for completed cards, mark it below — those cards will be imported as completed in kloudboard.
          </p>
          <div className="space-y-1.5 max-h-[30vh] overflow-y-auto">
            {columnMappings.map((mapping, index) => (
              <div
                key={mapping.importedName}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg border transition-colors ${
                  !mapping.included
                    ? "bg-gray-50/50 border-[#E4E7EB] opacity-50"
                    : mapping.isDoneColumn
                      ? "bg-green-50/50 border-green-200"
                      : "bg-gray-50 border-[#E4E7EB]"
                }`}
              >
                {/* Include checkbox */}
                <Checkbox
                  checked={mapping.included}
                  onCheckedChange={(checked) =>
                    updateColumnMapping(index, {
                      included: !!checked,
                      isDoneColumn: !checked ? false : mapping.isDoneColumn,
                    })
                  }
                  className="shrink-0"
                />

                {/* Column info */}
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-gray-700 font-medium truncate block">
                    {mapping.importedName}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {mapping.cardCount} {mapping.cardCount === 1 ? "card" : "cards"}
                  </span>
                </div>

                {/* Done column toggle */}
                {mapping.included && (
                  <button
                    type="button"
                    onClick={() => updateColumnMapping(index, { isDoneColumn: !mapping.isDoneColumn })}
                    className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      mapping.isDoneColumn
                        ? "bg-green-100 text-green-700 border border-green-200"
                        : "bg-white text-gray-400 border border-[#E4E7EB] hover:text-gray-600 hover:border-gray-300"
                    }`}
                  >
                    <CircleCheck className="h-3 w-3" />
                    {mapping.isDoneColumn ? "Completed column" : "Mark as completed column"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* Labels section */}
      {hasLabels && (
        <Collapsible open={labelsOpen} onOpenChange={setLabelsOpen}>
          <CollapsibleTrigger className="flex items-center gap-2 w-full text-left py-1.5">
            <Tag className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-xs font-medium text-gray-500 flex-1">
              Labels ({labelMappings.length})
            </span>
            <ChevronDown className={`h-3.5 w-3.5 text-gray-400 transition-transform ${labelsOpen ? "" : "-rotate-90"}`} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="space-y-1.5 mt-1.5 max-h-[30vh] overflow-y-auto">
              {labelMappings.map((mapping, index) => (
                <div
                  key={mapping.importedName}
                  className="flex items-center gap-2.5 p-2 rounded-lg bg-gray-50 border border-[#E4E7EB]"
                >
                  <div className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: mapping.color }}
                      />
                      <span className="text-sm text-gray-700 font-medium truncate">
                        {mapping.importedName}
                      </span>
                    </span>
                    <span className="text-[11px] text-gray-400 ml-4">
                      {mapping.cardCount} {mapping.cardCount === 1 ? "card" : "cards"}
                    </span>
                  </div>
                  <ArrowRight className="h-3 w-3 text-gray-300 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <Select
                      value={
                        mapping.action === "map" && mapping.targetLabelId
                          ? mapping.targetLabelId
                          : mapping.action === "skip"
                            ? MAPPING_VALUES.SKIP
                            : MAPPING_VALUES.CREATE_NEW
                      }
                      onValueChange={(v) => {
                        if (v === MAPPING_VALUES.CREATE_NEW) {
                          updateLabelMapping(index, { action: "create", targetLabelId: undefined, targetLabelName: undefined });
                        } else if (v === MAPPING_VALUES.SKIP) {
                          updateLabelMapping(index, { action: "skip", targetLabelId: undefined, targetLabelName: undefined });
                        } else {
                          const label = existingLabels.find((l) => l.id === v);
                          updateLabelMapping(index, { action: "map", targetLabelId: v, targetLabelName: label?.name });
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs rounded-md border-[#E4E7EB] bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={MAPPING_VALUES.CREATE_NEW}>
                          <span className="flex items-center gap-1.5">
                            <Plus className="h-3 w-3" />
                            Create new
                          </span>
                        </SelectItem>
                        <SelectItem value={MAPPING_VALUES.SKIP}>Skip</SelectItem>
                        {existingLabels.map((label) => (
                          <SelectItem key={label.id} value={label.id}>
                            <span className="flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: label.color }} />
                              {label.name}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* Summary bar */}
      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500 pt-1">
        {summaryParts.map((part, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-gray-300">|</span>}
            {part}
          </span>
        ))}
      </div>
    </div>
  );
}

// Helper to build initial label mappings with auto-matching
export function buildLabelMappings(
  parsed: ParsedBoard,
  existingLabels: { id: string; name: string; color: string }[]
): LabelMapping[] {
  return parsed.labels.map((labelName, i) => {
    const cardCount = parsed.cards.filter((c) => c.labels.includes(labelName)).length;
    const match = existingLabels.find(
      (l) => l.name.toLowerCase() === labelName.toLowerCase()
    );
    if (match) {
      return {
        importedName: labelName,
        cardCount,
        action: "map" as const,
        targetLabelId: match.id,
        targetLabelName: match.name,
        color: match.color,
      };
    }
    return {
      importedName: labelName,
      cardCount,
      action: "create" as const,
      color: LABEL_COLORS[i % LABEL_COLORS.length],
    };
  });
}

// Helper to build initial column mappings with done-column auto-detection
export function buildColumnMappings(parsed: ParsedBoard): ColumnMapping[] {
  return parsed.lists.map((listName) => {
    const cardCount = parsed.cards.filter((c) => c.listName === listName).length;
    const nameLower = listName.toLowerCase().trim();
    const isDone = DONE_COLUMN_PATTERNS.some(
      (pattern) => nameLower === pattern || nameLower.includes(pattern)
    );
    return {
      importedName: listName,
      cardCount,
      included: true,
      isDoneColumn: isDone,
    };
  });
}
