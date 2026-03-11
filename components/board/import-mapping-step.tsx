"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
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
  Users,
  LayoutList,
  Loader2,
} from "lucide-react";
import type { ColumnMapping, LabelMapping, MemberMappingEntry } from "@/lib/csv/types";
import type { ParsedBoard } from "@/lib/csv/types";
import { MAPPING_VALUES } from "@/lib/csv/types";
import type { KanbanStage } from "@/lib/types/video.types";
import type { TeamMemberInfo } from "@/lib/types/team.types";

const LABEL_COLORS = [
  "#3B82F6", "#EF4444", "#10B981", "#F59E0B", "#8B5CF6",
  "#EC4899", "#6366F1", "#14B8A6", "#F97316", "#06B6D4",
];

interface ImportMappingStepProps {
  columnMappings: ColumnMapping[];
  onColumnMappingChange: (index: number, value: string) => void;
  existingStages: KanbanStage[];
  labelMappings: LabelMapping[];
  onLabelMappingsChange: (mappings: LabelMapping[]) => void;
  memberMappings: MemberMappingEntry[];
  onMemberMappingsChange: (mappings: MemberMappingEntry[]) => void;
  existingLabels: { id: string; name: string; color: string }[];
  existingMembers: TeamMemberInfo[];
  loading?: boolean;
}

export function ImportMappingStep({
  columnMappings,
  onColumnMappingChange,
  existingStages,
  labelMappings,
  onLabelMappingsChange,
  memberMappings,
  onMemberMappingsChange,
  existingLabels,
  existingMembers,
  loading,
}: ImportMappingStepProps) {
  const [columnsOpen, setColumnsOpen] = useState(true);
  const [labelsOpen, setLabelsOpen] = useState(true);
  const [membersOpen, setMembersOpen] = useState(true);

  const hasLabels = labelMappings.length > 0;
  const hasMembers = memberMappings.length > 0;

  const updateLabelMapping = (index: number, update: Partial<LabelMapping>) => {
    const next = [...labelMappings];
    next[index] = { ...next[index], ...update };
    onLabelMappingsChange(next);
  };

  const updateMemberMapping = (index: number, update: Partial<MemberMappingEntry>) => {
    const next = [...memberMappings];
    next[index] = { ...next[index], ...update };
    onMemberMappingsChange(next);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      </div>
    );
  }

  // Summary counts
  const newCols = columnMappings.filter((m) => m.action === "create").length;
  const mappedCols = columnMappings.filter((m) => m.action === "map").length;
  const newLabels = labelMappings.filter((m) => m.action === "create").length;
  const mappedLabels = labelMappings.filter((m) => m.action === "map").length;
  const inviteMembers = memberMappings.filter((m) => m.action === "invite").length;
  const mappedMembers = memberMappings.filter((m) => m.action === "map").length;

  const summaryParts: string[] = [];
  if (newCols > 0) summaryParts.push(`${newCols} new column${newCols !== 1 ? "s" : ""}`);
  if (mappedCols > 0) summaryParts.push(`${mappedCols} mapped column${mappedCols !== 1 ? "s" : ""}`);
  if (newLabels > 0) summaryParts.push(`${newLabels} new label${newLabels !== 1 ? "s" : ""}`);
  if (mappedLabels > 0) summaryParts.push(`${mappedLabels} mapped label${mappedLabels !== 1 ? "s" : ""}`);
  if (inviteMembers > 0) summaryParts.push(`${inviteMembers} invite${inviteMembers !== 1 ? "s" : ""}`);
  if (mappedMembers > 0) summaryParts.push(`${mappedMembers} mapped member${mappedMembers !== 1 ? "s" : ""}`);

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
          <div className="space-y-1.5 mt-1.5 max-h-[30vh] overflow-y-auto">
            {columnMappings.map((mapping, index) => (
              <div
                key={mapping.importedName}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-gray-50 border border-[#E4E7EB]"
              >
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-gray-700 font-medium truncate block">
                    {mapping.importedName}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {mapping.cardCount} {mapping.cardCount === 1 ? "card" : "cards"}
                  </span>
                </div>
                <ArrowRight className="h-3 w-3 text-gray-300 shrink-0" />
                <div className="flex-1 min-w-0">
                  <Select
                    value={mapping.action === "map" && mapping.targetStageId ? mapping.targetStageId : MAPPING_VALUES.CREATE_NEW}
                    onValueChange={(v) => onColumnMappingChange(index, v)}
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
                      {existingStages.map((stage) => (
                        <SelectItem key={stage.id} value={stage.id}>
                          {stage.name}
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

      {/* Members section */}
      {hasMembers && (
        <Collapsible open={membersOpen} onOpenChange={setMembersOpen}>
          <CollapsibleTrigger className="flex items-center gap-2 w-full text-left py-1.5">
            <Users className="h-3.5 w-3.5 text-gray-400" />
            <span className="text-xs font-medium text-gray-500 flex-1">
              Members ({memberMappings.length})
            </span>
            <ChevronDown className={`h-3.5 w-3.5 text-gray-400 transition-transform ${membersOpen ? "" : "-rotate-90"}`} />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="space-y-1.5 mt-1.5 max-h-[30vh] overflow-y-auto">
              {memberMappings.map((mapping, index) => (
                <div
                  key={mapping.importedName}
                  className="p-2 rounded-lg bg-gray-50 border border-[#E4E7EB] space-y-1.5"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 min-w-0">
                      <span className="text-sm text-gray-700 font-medium truncate block">
                        {mapping.importedName}
                      </span>
                      <span className="text-[11px] text-gray-400">
                        {mapping.cardCount} {mapping.cardCount === 1 ? "card" : "cards"}
                      </span>
                    </div>
                    <ArrowRight className="h-3 w-3 text-gray-300 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <Select
                        value={
                          mapping.action === "map" && mapping.targetUserId
                            ? mapping.targetUserId
                            : mapping.action === "skip"
                              ? MAPPING_VALUES.SKIP
                              : MAPPING_VALUES.INVITE
                        }
                        onValueChange={(v) => {
                          if (v === MAPPING_VALUES.INVITE) {
                            updateMemberMapping(index, { action: "invite", targetUserId: undefined, targetUserName: undefined });
                          } else if (v === MAPPING_VALUES.SKIP) {
                            updateMemberMapping(index, { action: "skip", targetUserId: undefined, targetUserName: undefined, inviteEmail: undefined });
                          } else {
                            const member = existingMembers.find((m) => m.user_id === v);
                            updateMemberMapping(index, {
                              action: "map",
                              targetUserId: v,
                              targetUserName: member?.full_name || member?.email || undefined,
                              inviteEmail: undefined,
                            });
                          }
                        }}
                      >
                        <SelectTrigger className="h-7 text-xs rounded-md border-[#E4E7EB] bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={MAPPING_VALUES.INVITE}>Invite to project</SelectItem>
                          <SelectItem value={MAPPING_VALUES.SKIP}>Skip</SelectItem>
                          {existingMembers.map((member) => (
                            <SelectItem key={member.user_id} value={member.user_id}>
                              <span className="truncate">{member.full_name || member.email}</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {mapping.action === "invite" && (
                    <Input
                      type="email"
                      placeholder="Email address to invite"
                      value={mapping.inviteEmail || ""}
                      onChange={(e) => updateMemberMapping(index, { inviteEmail: e.target.value })}
                      className="h-7 text-xs rounded-md border-[#E4E7EB]"
                    />
                  )}
                </div>
              ))}
            </div>
            {memberMappings.some((m) => m.action === "invite") && (
              <p className="text-[11px] text-gray-400 mt-2">
                Invited members will be assigned to their cards once they accept
              </p>
            )}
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

// Helper to build initial member mappings with auto-matching
// Unmatched members default to "invite" so users are prompted to add them
export function buildMemberMappings(
  parsed: ParsedBoard,
  existingMembers: TeamMemberInfo[]
): MemberMappingEntry[] {
  return parsed.members.map((memberName) => {
    const cardCount = parsed.cards.filter((c) => c.members.includes(memberName)).length;
    const nameLower = memberName.toLowerCase();
    const match = existingMembers.find(
      (m) =>
        m.full_name?.toLowerCase() === nameLower ||
        m.email?.toLowerCase() === nameLower
    );
    if (match) {
      return {
        importedName: memberName,
        cardCount,
        action: "map" as const,
        targetUserId: match.user_id,
        targetUserName: match.full_name || match.email,
      };
    }
    // Default to invite — pre-fill email if name looks like one
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberName);
    return {
      importedName: memberName,
      cardCount,
      action: "invite" as const,
      inviteEmail: isEmail ? memberName : undefined,
    };
  });
}
