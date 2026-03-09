"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import {
  BookmarkPlus,
  Loader2,
  Columns3,
  Tag,
  LayoutGrid,
  CheckSquare,
  RefreshCw,
  Plus,
  Check,
  Lock,
  Users2,
  Globe,
  Link,
  Copy,

} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Board, BoardVisibility } from "@/lib/types/video.types";
import type { BoardTemplate } from "@/lib/types/board-template.types";
import { VisibilityBadge } from "@/components/board-templates/visibility-badge";

interface MemberInfo {
  user_id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
}

interface SaveAsTemplateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  board: Board;
  onSuccess: (templateId: string, shareUrl?: string) => void;
  members?: MemberInfo[];
}

interface BoardStats {
  stageCount: number;
  labelCount: number;
  cardCount: number;
  checklistItemCount: number;
}

type SaveMode = "new" | "update";
type AccessLevel = "private" | "workspace" | "public";

function visibilityFromState(level: AccessLevel, community: boolean): BoardVisibility {
  if (level === "private") return "private";
  if (level === "workspace") return "workspace";
  return community ? "marketplace" : "shared";
}

function getMemberInitials(member: MemberInfo): string {
  if (member.full_name) {
    return member.full_name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  }
  return member.email.charAt(0).toUpperCase();
}

export function SaveAsTemplateModal({
  open,
  onOpenChange,
  projectId,
  board,
  onSuccess,
  members = [],
}: SaveAsTemplateModalProps) {
  const [mode, setMode] = useState<SaveMode>("new");
  const [name, setName] = useState(board.name);
  const [description, setDescription] = useState(board.description || "");
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("private");
  const [excludedMembers, setExcludedMembers] = useState<Set<string>>(new Set());
  const [addToCommunity, setAddToCommunity] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<BoardStats>({
    stageCount: 0,
    labelCount: 0,
    cardCount: 0,
    checklistItemCount: 0,
  });
  const [loadingStats, setLoadingStats] = useState(false);

  const [loadingMembers, setLoadingMembers] = useState(false);
  const [fetchedMembers, setFetchedMembers] = useState<MemberInfo[]>([]);

  // Update existing template state
  const [existingTemplates, setExistingTemplates] = useState<BoardTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  const { toast } = useToast();

  // Use passed-in members if available, otherwise use fetched ones
  const resolvedMembers = members.length > 0 ? members : fetchedMembers;

  useEffect(() => {
    if (open) {
      setMode("new");
      setName(board.name);
      setDescription(board.description || "");
      setAccessLevel("private");
      setAddToCommunity(false);
      setExcludedMembers(new Set());
      setCopied(false);
      setSelectedTemplateId(null);
      fetchStats();
      fetchExistingTemplates();
      if (members.length === 0) fetchMembers();
    }
  }, [open, board]);

  const fetchStats = async () => {
    setLoadingStats(true);
    try {
      const [stagesRes, videosRes, labelsRes] = await Promise.all([
        apiFetch(`/api/projects/${projectId}/stages?board_id=${board.id}`),
        apiFetch(`/api/projects/${projectId}/videos?board_id=${board.id}`),
        apiFetch(`/api/projects/${projectId}/labels`),
      ]);

      let stageCount = 0;
      let cardCount = 0;
      let labelCount = 0;
      let checklistItemCount = 0;

      if (stagesRes.ok) {
        const data = await stagesRes.json();
        stageCount = (data.stages || []).length;
      }
      if (videosRes.ok) {
        const data = await videosRes.json();
        const videos = data.videos || [];
        cardCount = videos.length;
        checklistItemCount = videos.reduce(
          (sum: number, v: any) => sum + (v.checklist_items?.length || 0),
          0
        );
      }
      if (labelsRes.ok) {
        const data = await labelsRes.json();
        labelCount = (data.labels || []).length;
      }

      setStats({ stageCount, labelCount, cardCount, checklistItemCount });
    } catch {
      // silent
    } finally {
      setLoadingStats(false);
    }
  };

  const fetchExistingTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const res = await apiFetch("/api/board-templates");
      if (res.ok) {
        const data = await res.json();
        setExistingTemplates(data.templates || []);
      }
    } catch {
      // silent
    } finally {
      setLoadingTemplates(false);
    }
  };

  const fetchMembers = async () => {
    setLoadingMembers(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/team`);
      if (res.ok) {
        const data = await res.json();
        const list: MemberInfo[] = (data.members || []).map((m: any) => ({
          user_id: m.user_id || m.id,
          email: m.email || "",
          full_name: m.full_name,
          avatar_url: m.avatar_url,
        }));
        setFetchedMembers(list);
      }
    } catch {
      // silent
    } finally {
      setLoadingMembers(false);
    }
  };

  const selectTemplate = (template: BoardTemplate) => {
    setSelectedTemplateId(template.id);
    setName(template.name);
    setDescription(template.description || "");
    if (template.is_public) {
      setAccessLevel("public");
      setAddToCommunity(true);
    } else {
      setAccessLevel("private");
      setAddToCommunity(false);
    }
  };

  const handleModeChange = (newMode: SaveMode) => {
    setMode(newMode);
    if (newMode === "new") {
      setSelectedTemplateId(null);
      setName(board.name);
      setDescription(board.description || "");
      setAccessLevel("private");
      setAddToCommunity(false);
      setExcludedMembers(new Set());
    }
  };

  const toggleMember = (userId: string) => {
    setExcludedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (mode === "update" && !selectedTemplateId) return;

    setLoading(true);
    try {
      const derivedVisibility = visibilityFromState(accessLevel, addToCommunity);
      const body: Record<string, any> = {
        name: name.trim(),
        description: description.trim() || undefined,
        visibility: derivedVisibility,
      };

      if (accessLevel === "workspace" && excludedMembers.size > 0) {
        body.excluded_member_ids = Array.from(excludedMembers);
      }

      if (mode === "update" && selectedTemplateId) {
        body.template_id = selectedTemplateId;
      }

      const res = await apiFetch(
        `/api/projects/${projectId}/boards/${board.id}/save-as-template`,
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const template = data.template;

        if (mode === "update") {
          toast({ title: "Template updated!" });
        } else if (accessLevel === "public" && template.share_url) {
          toast({
            title: "Template saved!",
            description: "Your template is now shareable.",
          });
        } else {
          toast({ title: "Template saved!" });
        }

        onOpenChange(false);
        onSuccess(template.id, template.share_url);
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Error",
          description: err.error || `Failed to ${mode === "update" ? "update" : "save"} template`,
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: `Failed to ${mode === "update" ? "update" : "save"} template`,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const statItems = [
    { icon: Columns3, label: "stages", count: stats.stageCount },
    { icon: Tag, label: "labels", count: stats.labelCount },
    { icon: LayoutGrid, label: "cards", count: stats.cardCount },
    { icon: CheckSquare, label: "checklist items", count: stats.checklistItemCount },
  ];

  const hasExistingTemplates = existingTemplates.length > 0;
  const includedMemberCount = resolvedMembers.length - excludedMembers.size;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Save as Template</DialogTitle>
        <DialogDescription className="sr-only">
          Save this board as a reusable template
        </DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <BookmarkPlus className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">
              Save as template
            </h2>
            <p className="text-xs text-gray-500 truncate">{board.name}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="min-w-0 overflow-hidden">
          <div className="px-5 py-4 space-y-4 max-h-[60vh] overflow-y-auto min-w-0">
            {/* Mode toggle - only show if there are existing templates */}
            {hasExistingTemplates && (
              <div className="flex gap-1 p-0.5 bg-gray-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleModeChange("new")}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                    mode === "new"
                      ? "bg-white text-gray-900 shadow-sm"
                      : "text-gray-500 hover:text-gray-700"
                  )}
                >
                  <Plus className="h-3 w-3" />
                  New template
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange("update")}
                  className={cn(
                    "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all",
                    mode === "update"
                      ? "bg-white text-gray-900 shadow-sm"
                      : "text-gray-500 hover:text-gray-700"
                  )}
                >
                  <RefreshCw className="h-3 w-3" />
                  Update existing
                </button>
              </div>
            )}

            {/* Existing templates list */}
            {mode === "update" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">
                  Select template to update
                </label>
                {loadingTemplates ? (
                  <div className="space-y-1.5">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-[#E4E7EB] px-3 py-2.5"
                      >
                        <Skeleton className="h-3.5 w-32 rounded" />
                        <Skeleton className="h-2.5 w-20 rounded mt-1.5" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[180px] overflow-y-auto">
                    {existingTemplates.map((template) => {
                      const isSelected = selectedTemplateId === template.id;
                      const stageCount = template.stages?.length || 0;
                      const cardCount = template.cards?.length || 0;

                      return (
                        <button
                          key={template.id}
                          type="button"
                          onClick={() => selectTemplate(template)}
                          className={cn(
                            "w-full text-left rounded-lg border px-3 py-2.5 transition-all",
                            isSelected
                              ? "border-gray-900 bg-gray-50 ring-1 ring-gray-900"
                              : "border-[#E4E7EB] hover:border-gray-300 hover:bg-gray-50/50"
                          )}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-medium text-gray-900 truncate flex-1">
                              {template.name}
                            </span>
                            {isSelected && (
                              <div className="h-4 w-4 rounded-full bg-gray-900 flex items-center justify-center shrink-0">
                                <Check className="h-2.5 w-2.5 text-white" />
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 mt-1 text-[11px] text-gray-400">
                            <span>{stageCount} {stageCount === 1 ? "stage" : "stages"}</span>
                            <span className="text-gray-200">&middot;</span>
                            <span>{cardCount} {cardCount === 1 ? "card" : "cards"}</span>
                            {template.is_public && (
                              <>
                                <span className="text-gray-200">&middot;</span>
                                <VisibilityBadge visibility="marketplace" />
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">
                Template name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Template name"
                className="h-9 text-sm"
                autoFocus={mode === "new"}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">
                Description{" "}
                <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what this template is for..."
                className="min-h-[60px] resize-none text-sm"
              />
            </div>

            {/* Visibility */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">
                Visibility
              </label>
              <Select
                value={accessLevel}
                onValueChange={(v) => {
                  setAccessLevel(v as AccessLevel);
                  if (v === "private") {
                    setAddToCommunity(false);
                    setExcludedMembers(new Set());
                  }
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="private">
                    <span className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                      <span>Private</span>
                      <span className="text-gray-400 font-normal ml-1">just me</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="workspace">
                    <span className="flex items-center gap-2">
                      <Users2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                      <span>Workspace</span>
                      <span className="text-gray-400 font-normal ml-1">all members</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="public">
                    <span className="flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                      <span>Public</span>
                      <span className="text-gray-400 font-normal ml-1">share a link</span>
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Workspace: member checklist */}
            {accessLevel === "workspace" && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-gray-500">
                    Members with access
                  </label>
                  <span className="text-[11px] text-gray-400 tabular-nums">
                    {includedMemberCount} of {resolvedMembers.length}
                  </span>
                </div>
                {loadingMembers ? (
                  <div className="rounded-lg border border-[#E4E7EB] px-3 py-3 space-y-2.5">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center gap-2.5">
                        <Skeleton className="h-4 w-4 rounded" />
                        <Skeleton className="h-6 w-6 rounded-full" />
                        <Skeleton className="h-3.5 w-24 rounded" />
                      </div>
                    ))}
                  </div>
                ) : resolvedMembers.length === 0 ? (
                  <p className="text-xs text-gray-400 py-3 text-center">
                    No workspace members yet.
                  </p>
                ) : (
                  <div className="rounded-lg border border-[#E4E7EB] divide-y divide-[#E4E7EB] max-h-[140px] overflow-y-auto">
                    {resolvedMembers.map((member) => {
                      const isIncluded = !excludedMembers.has(member.user_id);
                      return (
                        <button
                          key={member.user_id}
                          type="button"
                          onClick={() => toggleMember(member.user_id)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-gray-50 transition-colors text-left"
                        >
                          <div
                            className={cn(
                              "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors",
                              isIncluded
                                ? "bg-gray-900 border-gray-900"
                                : "border-gray-300 bg-white"
                            )}
                          >
                            {isIncluded && <Check className="h-2.5 w-2.5 text-white" />}
                          </div>
                          <Avatar className="h-6 w-6 shrink-0">
                            <AvatarImage src={member.avatar_url || undefined} />
                            <AvatarFallback className="text-[9px] font-medium bg-gray-100 text-gray-600">
                              {getMemberInitials(member)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm text-gray-700 truncate">
                            {member.full_name || member.email}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Public: share link */}
            {accessLevel === "public" && (
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex-1 flex items-center gap-2 h-9 px-3 rounded-lg border border-[#E4E7EB] bg-gray-50 min-w-0 overflow-hidden">
                  <Link className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                  <span className="text-xs text-gray-500 truncate min-w-0">
                    {`${board.share_url || `${typeof window !== "undefined" ? window.location.origin : ""}/t/${board.slug || board.id}`}${board.affiliate_code ? `?via=${board.affiliate_code}` : ""}`}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 w-9 p-0 shrink-0"
                  onClick={() => {
                    const baseUrl = board.share_url || `${typeof window !== "undefined" ? window.location.origin : ""}/t/${board.slug || board.id}`;
                    const url = `${baseUrl}${board.affiliate_code ? `?via=${board.affiliate_code}` : ""}`;
                    navigator.clipboard.writeText(url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-green-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            )}

            {/* Community toggle (public only) */}
            {accessLevel === "public" && (
              <div className="flex items-center gap-3 rounded-lg border border-[#E4E7EB] px-3.5 py-3 min-w-0">
                <div className="flex-1 min-w-0 overflow-hidden">
                  <p className="text-sm font-medium text-gray-700 truncate">Add to community</p>
                  <p className="text-xs text-gray-400 truncate">Let others discover and use your template</p>
                </div>
                <Switch checked={addToCommunity} onCheckedChange={setAddToCommunity} className="shrink-0" />
              </div>
            )}

            <Separator />

            {/* Summary */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-500">
                {mode === "update"
                  ? "This will replace the template with:"
                  : "This template will include:"}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {statItems.map(({ icon: Icon, label, count }) => (
                  <div
                    key={label}
                    className="flex items-center gap-2 text-xs text-gray-600"
                  >
                    <Icon className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                    <span className="truncate">
                      {loadingStats ? (
                        <span className="inline-block h-3 w-6 bg-gray-100 rounded animate-pulse" />
                      ) : (
                        <span className="font-medium tabular-nums">{count}</span>
                      )}{" "}
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                loading ||
                !name.trim() ||
                (mode === "update" && !selectedTemplateId)
              }
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === "update" ? "Update Template" : "Save Template"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
