"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  KANBAN_QUERY_KEY,
  removeKanbanVideoFromCache,
  type KanbanData,
} from "@/hooks/use-kanban-data";
import { Check, X, ChevronDown, Plus, Users, MoreHorizontal, Trash2, CheckCircle2, Loader2, Pencil } from "lucide-react";
import {
  VideoWithDetails,
  VideoChecklistItem,
  VideoFinancial,
  KanbanStage,
  VideoAssignee,
  VideoActivityLog,
} from "@/lib/types/video.types";
import { useAuth } from "@/hooks/use-auth";
import { useAccountProfile } from "@/hooks/use-account-profile";
import { getAuthViewerProfile } from "@/lib/user-profile";
import { VideoCommentsTab } from "./video-comments-tab";
import { VideoAttachmentsTab } from "./video-attachments-tab";
import {
  VideoMetadataSection,
  type VideoAssigneesSyncMeta,
  type VideoLabelsSyncMeta,
} from "./video-metadata-section";
import { VideoCompletionModal } from "./video-completion-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function uniqueKanbanStagesById(stages: KanbanStage[]): KanbanStage[] {
  const seen = new Set<string>();
  const out: KanbanStage[] = [];
  for (const s of stages) {
    const id = s?.id;
    if (typeof id !== "string" || id.length === 0) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(s);
  }
  return out;
}

function isOptimisticChecklistItemId(id: string): boolean {
  return id.startsWith("tmp-");
}

/** Server checklist as base; keep prev-only optimistic rows (tmp-*) missing from the snapshot — not real IDs the server dropped (e.g. after delete). */
function mergeChecklistItemsPreserving(
  serverItems: VideoChecklistItem[] | undefined,
  prevItems: VideoChecklistItem[] | undefined,
): VideoChecklistItem[] {
  const server = serverItems || [];
  const prev = prevItems || [];
  const ids = new Set(server.map((i) => i.id));
  const extras = prev.filter(
    (i) =>
      typeof i.id === "string" &&
      i.id.length > 0 &&
      !ids.has(i.id) &&
      isOptimisticChecklistItemId(i.id),
  );
  const merged = [...server, ...extras];
  merged.sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  return merged;
}

function sortChecklistItemsByOrder(items: VideoChecklistItem[]): VideoChecklistItem[] {
  return [...items].sort((a, b) => {
    const oa = a.order_index ?? 0;
    const ob = b.order_index ?? 0;
    if (oa !== ob) return oa - ob;
    const ta = a.created_at ?? "";
    const tb = b.created_at ?? "";
    if (ta !== tb) return ta.localeCompare(tb);
    return a.id.localeCompare(b.id);
  });
}

function computeChecklistInsertTargetOrder(
  stageItemsSorted: VideoChecklistItem[],
  headerId: string,
): { targetOrder: number; sendAfterHeaderId: boolean } {
  if (headerId === "default") {
    const maxOrder = stageItemsSorted.reduce((m, i) => Math.max(m, i.order_index ?? 0), -1);
    return { targetOrder: maxOrder + 1, sendAfterHeaderId: false };
  }
  const headerIdx = stageItemsSorted.findIndex((r) => r.id === headerId && r.is_header === true);
  if (headerIdx === -1) {
    const maxOrder = stageItemsSorted.reduce((m, i) => Math.max(m, i.order_index ?? 0), -1);
    return { targetOrder: maxOrder + 1, sendAfterHeaderId: false };
  }
  let maxInSection = stageItemsSorted[headerIdx].order_index ?? 0;
  for (let j = headerIdx + 1; j < stageItemsSorted.length; j++) {
    if (stageItemsSorted[j].is_header) break;
    maxInSection = Math.max(maxInSection, stageItemsSorted[j].order_index ?? 0);
  }
  return { targetOrder: maxInSection + 1, sendAfterHeaderId: true };
}

function applyChecklistOrderShiftForStage(
  items: VideoChecklistItem[],
  stageName: string,
  targetOrder: number,
): VideoChecklistItem[] {
  return items.map((i) => {
    if (i.stage_name !== stageName) return i;
    const o = i.order_index ?? 0;
    if (o >= targetOrder) return { ...i, order_index: o + 1 };
    return i;
  });
}

interface VideoDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  videoId: string | null;
  onSuccess: () => void;
  previewMode?: boolean;
  previewVariant?: 1 | 2 | 3; // 1: minimal, 2: with checklist, 3: full (checklist + attachments)
  /** When provided, renders an "Open in Board" button in the header. */
  onOpenInBoard?: () => void;
  /** Board name for auto-folder in Drive uploads. */
  boardName?: string;
  /** Permission check; when not provided, all actions are allowed (e.g. preview). */
  can?: (permission: string) => boolean;
  /**
   * Optional pre-fetched data from parent views (board, dashboard)
   * so we don't refetch the same resources when opening the modal.
   */
  initialStages?: KanbanStage[];
  /** When set, stage list is loaded for this board only (avoids duplicate column names across boards). */
  boardId?: string | null;
  initialTeamMembers?: any[];
  /**
   * Optional pre-fetched/optimistic payload from the board card list.
   * When provided, the modal is prefilled immediately to avoid showing an empty frame.
   */
  initialVideo?: Partial<VideoWithDetails> | null;
}


export function VideoDetailModal({
  open,
  onOpenChange,
  projectId,
  videoId,
  onSuccess,
  previewMode = false,
  previewVariant = 3,
  boardName,
  can,
  onOpenInBoard,
  initialStages,
  boardId,
  initialTeamMembers,
  initialVideo,
}: VideoDetailModalProps) {
  const [video, setVideo] = useState<VideoWithDetails | null>(null);
  const [stages, setStages] = useState<KanbanStage[]>([]);
  const [newChecklistItem, setNewChecklistItem] = useState<Record<string, string>>({});
  const [isAddingChecklistItem, setIsAddingChecklistItem] = useState<Record<string, boolean>>({});
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [isUpdatingDescription, setIsUpdatingDescription] = useState(false);
  const [description, setDescription] = useState("");
  const [newFinancial, setNewFinancial] = useState({
    type: "income" as "income" | "expense",
    category: "",
    amount: "",
    description: "",
  });
  const [editingFinancial, setEditingFinancial] = useState<VideoFinancial | null>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingChecklistDelete, setPendingChecklistDelete] = useState<{ header: VideoChecklistItem | null; items: VideoChecklistItem[] } | null>(null);
  const [isDeletingChecklist, setIsDeletingChecklist] = useState(false);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [editingTitleValue, setEditingTitleValue] = useState("");
  const titleInputRef = useRef<HTMLInputElement>(null);
  const titleSaveInFlightRef = useRef(false);
  /** Until GET /details catches up, avoid regressing title when fastT > prevT but body is stale. */
  const pendingSavedTitleRef = useRef<{
    videoId: string;
    title: string;
    updatedAt: string;
    savedAt: number;
  } | null>(null);
  const PENDING_SAVED_TITLE_TTL_MS = 25_000;
  const { toast } = useToast();
  const { user: authUser } = useAuth();
  const { data: accountProfile } = useAccountProfile();
  const queryClient = useQueryClient();
  const fetchSeqRef = useRef(0);
  /** Blocks a second POST for the same checklist section while one is in flight (ref does not re-render). */
  const checklistAddInFlightRef = useRef<Set<string>>(new Set());
  const activityOptimisticSeqRef = useRef(0);
  const [activityOptimisticAppend, setActivityOptimisticAppend] = useState<
    | { key: number; entry: VideoActivityLog }
    | { key: number; entries: VideoActivityLog[] }
    | null
  >(null);

  const [activeRightTab, setActiveRightTab] = useState<"activity" | "comments">("comments");
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);

  useEffect(() => {
    if (!videoId) return;
    setActiveRightTab("comments");
  }, [videoId]);

  const kanbanQueryKey =
    boardId && String(boardId).trim().length > 0
      ? ([KANBAN_QUERY_KEY, projectId, boardId] as const)
      : ([KANBAN_QUERY_KEY, projectId] as const);

  const patchKanbanVideoFields = (
    targetVideoId: string,
    fields: {
      title?: string;
      labels?: VideoWithDetails["labels"];
      updated_at?: string;
      assignees?: VideoWithDetails["assignees"];
    },
  ) => {
    queryClient.setQueryData<KanbanData>(kanbanQueryKey, (old) => {
      if (!old) return old;
      const apply = (arr: any[]) =>
        (arr || []).map((v) =>
          v?.id === targetVideoId ? { ...v, ...fields } : v,
        );
      return {
        ...old,
        videos: apply(old.videos as any[]),
        archivedVideos: apply(old.archivedVideos as any[]),
      };
    });
  };

  const initialVideoRef = useRef(initialVideo);
  initialVideoRef.current = initialVideo;

  // Only when the card or modal context changes — not when kanban refetch replaces `initialStages` identity.
  useEffect(() => {
    return () => {
      fetchSeqRef.current += 1;
      pendingSavedTitleRef.current = null;
    };
  }, [open, videoId, projectId, boardId]);

  useEffect(() => {
    if (!open || !videoId) return;

    if (previewMode) {
      setVideo(null);
      setStages([]);
      setTeamMembers([]);
      return;
    }

    const iv = initialVideoRef.current;
    const prefill = iv && (iv as any).id === videoId ? (iv as any) : null;

    const stagesSnapshot = initialStages;
    const fallbackStatus =
      (stagesSnapshot && stagesSnapshot.length > 0 ? stagesSnapshot[0]?.name : null) || "default";
    const resolvedStatus = prefill?.status || fallbackStatus;

    const baseStub: VideoWithDetails = {
      id: videoId,
      project_id: projectId,
      board_id: boardId ?? undefined,
      title: prefill?.title || "",
      description: prefill?.description || "",
      status: resolvedStatus,
      custom_fields: prefill?.custom_fields || {},
      is_archived: Boolean(prefill?.is_archived) || false,
      archived_at: prefill?.archived_at,
      completed_at: prefill?.completed_at,
      due_date: prefill?.due_date,
      order_index: typeof prefill?.order_index === "number" ? prefill?.order_index : 0,
      created_at: prefill?.created_at || new Date().toISOString(),
      updated_at: prefill?.updated_at || new Date().toISOString(),
      template: prefill?.template,
      checklist_items: prefill?.checklist_items,
      financials: prefill?.financials,
      script: prefill?.script,
      labels: prefill?.labels,
      assignees: prefill?.assignees,
      comments: prefill?.comments,
      attachments: prefill?.attachments,
      activity: prefill?.activity,
      comment_count: prefill?.comment_count,
    } as any;

    setVideo(prefill ? ({ ...baseStub, ...prefill, status: resolvedStatus } as any) : baseStub);
    setDescription(prefill?.description || baseStub.description || "");

    fetchVideo();

    if (stagesSnapshot && stagesSnapshot.length > 0) {
      setStages(uniqueKanbanStagesById(stagesSnapshot));
    } else {
      fetchStages();
    }
    if (initialTeamMembers && initialTeamMembers.length > 0) {
      setTeamMembers(initialTeamMembers);
    } else {
      fetchTeamMembers();
    }
  }, [open, videoId, projectId, previewMode, previewVariant, boardId]);

  useEffect(() => {
    if (!open || !videoId || previewMode) return;
    if (initialStages && initialStages.length > 0) {
      setStages(uniqueKanbanStagesById(initialStages));
    }
  }, [open, videoId, previewMode, initialStages]);

  useEffect(() => {
    if (!open || !videoId || previewMode) return;
    if (initialTeamMembers && initialTeamMembers.length > 0) {
      setTeamMembers(initialTeamMembers);
    }
  }, [open, videoId, previewMode, initialTeamMembers]);

  const fetchVideo = async () => {
    if (!videoId) return;

    try {
      const seq = ++fetchSeqRef.current;

      // 1) Fast payload: render the modal immediately.
      const fastResponse = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/details?fast=1&includeComments=1&includeActivity=1`,
      );

      if (fastResponse.ok) {
        const fastData = await fastResponse.json();
        const fastVideo = fastData.video as VideoWithDetails | undefined | null;
        if (seq === fetchSeqRef.current) {
          setVideo((prev) => {
            if (!fastVideo) return null;

            let pending = pendingSavedTitleRef.current;
            if (pending && pending.videoId === fastVideo.id) {
              const age = Date.now() - pending.savedAt;
              if (age > PENDING_SAVED_TITLE_TTL_MS) {
                pendingSavedTitleRef.current = null;
                pending = null;
              } else if (fastVideo.title === pending.title) {
                pendingSavedTitleRef.current = null;
                pending = null;
              }
            }
            if (pending && pending.videoId === fastVideo.id && fastVideo.title !== pending.title) {
              return {
                ...fastVideo,
                title: pending.title,
                updated_at: pending.updatedAt,
                checklist_items: mergeChecklistItemsPreserving(
                  fastVideo.checklist_items,
                  prev?.checklist_items,
                ),
              };
            }

            if (!prev || prev.id !== fastVideo.id) return fastVideo;
            const mergedChecklist = mergeChecklistItemsPreserving(
              fastVideo.checklist_items,
              prev.checklist_items,
            );
            if (prev.title === fastVideo.title) {
              return { ...fastVideo, checklist_items: mergedChecklist };
            }
            const prevT = Date.parse(String(prev.updated_at || "")) || 0;
            const fastT = Date.parse(String(fastVideo.updated_at || "")) || 0;
            if (fastT > prevT) {
              return { ...fastVideo, checklist_items: mergedChecklist };
            }
            return {
              ...fastVideo,
              title: prev.title,
              updated_at: prev.updated_at ?? fastVideo.updated_at,
              checklist_items: mergedChecklist,
            };
          });
          setDescription(fastVideo?.description || "");
        }

        // Keep the kanban list in sync with labels/title from the fast payload (avoid stale title regressions).
        if (fastVideo?.id) {
          queryClient.setQueryData<KanbanData>(kanbanQueryKey, (old) => {
            if (!old) return old;
            const apply = (arr: any[]) =>
              (arr || []).map((v) => {
                if (v?.id !== fastVideo.id) return v;
                const next: Record<string, unknown> = {
                  ...v,
                  labels: fastVideo.labels || v.labels || [],
                };
                const pending = pendingSavedTitleRef.current;
                if (
                  pending &&
                  pending.videoId === fastVideo.id &&
                  Date.now() - pending.savedAt <= PENDING_SAVED_TITLE_TTL_MS &&
                  fastVideo.title !== pending.title
                ) {
                  next.title = pending.title;
                  next.updated_at = pending.updatedAt;
                  return next;
                }
                if (fastVideo.title != null && fastVideo.title !== "") {
                  const vT = Date.parse(String(v.updated_at || "")) || 0;
                  const fastT = Date.parse(String(fastVideo.updated_at || "")) || 0;
                  if (v.title !== fastVideo.title && vT >= fastT) {
                    next.title = v.title;
                  } else {
                    next.title = fastVideo.title;
                  }
                  if (fastVideo.updated_at) next.updated_at = fastVideo.updated_at;
                }
                return next;
              });

            return {
              ...old,
              videos: apply(old.videos as any[]),
              archivedVideos: apply(old.archivedVideos as any[]),
            };
          });
        }
      }
    } catch (error) {
      console.error("Error fetching video:", error);
    }
  };

  useEffect(() => {
    if (isEditingTitle && !isSavingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle, isSavingTitle]);

  const handleTitleSave = async () => {
    const trimmed = editingTitleValue.trim();
    if (!trimmed || !video) {
      setIsEditingTitle(false);
      return;
    }
    if (trimmed === video.title) {
      setIsEditingTitle(false);
      return;
    }
    if (titleSaveInFlightRef.current) return;

    const videoIdForPatch = video.id;
    const failedTitle = trimmed;

    titleSaveInFlightRef.current = true;
    setIsSavingTitle(true);

    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoIdForPatch}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      if (response.ok) {
        const nowIso = new Date().toISOString();
        pendingSavedTitleRef.current = {
          videoId: videoIdForPatch,
          title: trimmed,
          updatedAt: nowIso,
          savedAt: Date.now(),
        };
        patchKanbanVideoFields(videoIdForPatch, { title: trimmed, updated_at: nowIso });
        setVideo((prev) =>
          prev && prev.id === videoIdForPatch
            ? { ...prev, title: trimmed, updated_at: nowIso }
            : prev,
        );
        setIsEditingTitle(false);
        handleVideoUpdated();
        toast({ title: "Title updated" });
      } else {
        setEditingTitleValue(failedTitle);
        toast({ title: "Failed to update title", variant: "destructive" });
      }
    } catch {
      setEditingTitleValue(failedTitle);
      toast({ title: "Failed to update title", variant: "destructive" });
    } finally {
      titleSaveInFlightRef.current = false;
      setIsSavingTitle(false);
    }
  };

  const handleVideoUpdated = () => {
    setActivityRefreshKey((k) => k + 1);
    if (onSuccess) {
      onSuccess();
    }
    fetchVideo();
  };

  useEffect(() => {
    setActivityOptimisticAppend(null);
  }, [videoId]);

  type OptimisticActivityInput = Pick<
    VideoActivityLog,
    "action_type" | "entity_type" | "details"
  > &
    Partial<Pick<VideoActivityLog, "entity_id">>;

  /**
   * Same DB-backed avatar as comment rows. Prefer account profile, then any comment/team row
   * already returned with card details so the composer does not wait on a separate profile query.
   */
  const activityViewerProfile = useMemo(() => {
    const base = getAuthViewerProfile(authUser);
    if (!base) return null;
    const uid = base.userId;
    const dbAvatar = accountProfile?.avatar_url?.trim();
    let fromComment: string | undefined;
    for (const c of video?.comments ?? []) {
      const u = c.user?.avatar_url?.trim();
      if (c.user_id === uid && u) {
        fromComment = u;
        break;
      }
    }
    const member = teamMembers.find((m) => m.user_id === uid);
    const rosterAvatar =
      member?.avatar_url?.trim() ||
      member?.user?.avatar_url?.trim() ||
      undefined;
    const displayName =
      accountProfile?.full_name?.trim() ||
      (video?.comments ?? []).find((c) => c.user_id === uid)?.user?.full_name?.trim() ||
      member?.full_name ||
      member?.user?.full_name?.trim() ||
      base.full_name;
    return {
      ...base,
      full_name: displayName || base.full_name,
      avatar_url: dbAvatar || fromComment || rosterAvatar || undefined,
    };
  }, [
    authUser,
    accountProfile?.avatar_url,
    accountProfile?.full_name,
    teamMembers,
    video?.comments,
  ]);

  const appendOptimisticActivities = useCallback(
    (inputs: OptimisticActivityInput[]) => {
      const uid = typeof authUser?.id === "string" ? authUser.id : null;
      const vid = video?.id;
      if (!uid || !vid || inputs.length === 0) return;
      const key = ++activityOptimisticSeqRef.current;
      const now = new Date().toISOString();
      const u = authUser as Record<string, unknown> | null;
      const profile = getAuthViewerProfile(authUser);
      const userBlock = {
        id: uid,
        email: activityViewerProfile?.email ?? profile?.email ?? String(u?.email ?? ""),
        full_name: activityViewerProfile?.full_name ?? profile?.full_name ?? "",
        avatar_url: activityViewerProfile?.avatar_url,
      };
      const entries: VideoActivityLog[] = inputs.map((input, i) => ({
        id: `opt-act-${key}-${i}-${Date.now()}`,
        video_id: vid,
        user_id: uid,
        action_type: input.action_type,
        entity_type: input.entity_type,
        entity_id: input.entity_id,
        details: input.details || {},
        created_at: now,
        user: userBlock,
      }));
      setActivityOptimisticAppend(
        entries.length === 1 ? { key, entry: entries[0]! } : { key, entries },
      );
    },
    [authUser, activityViewerProfile, video?.id],
  );

  const appendOptimisticActivity = useCallback(
    (input: OptimisticActivityInput) => {
      appendOptimisticActivities([input]);
    },
    [appendOptimisticActivities],
  );

  const appendOptimisticChecklistActivity = useCallback(
    (title: string, entityId?: string | null) => {
      if (!String(title).trim()) return;
      appendOptimisticActivity({
        action_type: "add_checklist_item",
        entity_type: "video_checklist_items",
        entity_id: entityId ?? undefined,
        details: { title: String(title).trim() },
      });
    },
    [appendOptimisticActivity],
  );

  /** Assignee add/remove already updates VideoMetadataSection locally; sync modal + kanban cache only. */
  const handleAssigneesSynced = useCallback(
    (nextAssignees: VideoAssignee[], meta?: VideoAssigneesSyncMeta) => {
      if (!videoId) return;
      setVideo((prev) => (prev ? { ...prev, assignees: nextAssignees } : prev));
      if (previewMode) return;
      patchKanbanVideoFields(videoId, { assignees: nextAssignees });
      if (meta?.kind === "add") {
        appendOptimisticActivity({
          action_type: "add_member",
          entity_type: "video_assignees",
          details: {
            member_name: meta.memberName,
            user_id: meta.userId,
          },
        });
      } else if (meta?.kind === "remove") {
        appendOptimisticActivity({
          action_type: "remove_member",
          entity_type: "video_assignees",
          details: {
            member_name: meta.memberName,
            user_id: meta.userId,
          },
        });
      }
      setActivityRefreshKey((k) => k + 1);
    },
    [appendOptimisticActivity, previewMode, videoId],
  );

  /** Label assign/remove: patch React Query + modal state — no full /kanban or /details refetch. */
  const handleLabelsSynced = useCallback(
    (nextLabels: VideoWithDetails["labels"], meta: VideoLabelsSyncMeta) => {
      if (!videoId) return;
      setVideo((prev) => (prev ? { ...prev, labels: nextLabels ?? [] } : prev));
      if (previewMode) return;
      patchKanbanVideoFields(videoId, { labels: nextLabels });
      if (meta.kind === "add") {
        appendOptimisticActivity({
          action_type: "add_label",
          entity_type: "video_labels",
          details: {
            label_name: meta.labelName,
            label_id: meta.labelId,
          },
        });
      } else {
        appendOptimisticActivity({
          action_type: "remove_label",
          entity_type: "video_labels",
          details: {
            label_name: meta.labelName,
            label_id: meta.labelId,
          },
        });
      }
      setActivityRefreshKey((k) => k + 1);
    },
    [appendOptimisticActivity, previewMode, videoId],
  );

  const fetchStages = async () => {
    try {
      const qs =
        boardId && String(boardId).trim().length > 0
          ? `?board_id=${encodeURIComponent(String(boardId).trim())}`
          : "";
      const response = await apiFetch(`/api/projects/${projectId}/stages${qs}`);
      if (response.ok) {
        const data = await response.json();
        setStages(uniqueKanbanStagesById(data.stages || []));
      }
    } catch (error) {
      console.error("Error fetching stages:", error);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/team`);
      if (response.ok) {
        const data = await response.json();
        setTeamMembers(data.members || []);
      }
    } catch (error) {
      console.error("Error fetching team members:", error);
    }
  };

  const handleStatusChange = async (newStatus: string, targetStageId?: string) => {
    if (previewMode) {
      // In preview mode, update locally
      setVideo(prev => prev ? { ...prev, status: newStatus } : null);
      toast({ title: "Status updated" });
      return;
    }

    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(targetStageId ? { kanban_stage_id: targetStageId, status: newStatus } : { status: newStatus }),
      });

      if (response.ok) {
        setVideo(prev => prev ? { ...prev, status: newStatus, kanban_stage_id: targetStageId ?? prev.kanban_stage_id } : null);
        handleVideoUpdated();
        toast({ title: "Status updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update status", variant: "destructive" });
    }
  };

  const handleUpdateDescription = async () => {
    if (isUpdatingDescription) return;
    setIsUpdatingDescription(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }),
      });

      if (response.ok) {
        handleVideoUpdated();
        setIsEditingDescription(false);
        toast({ title: "Description updated" });
      }
    } catch (error) {
      toast({ title: "Failed to update description", variant: "destructive" });
    } finally {
      setIsUpdatingDescription(false);
    }
  };

  const handleToggleChecklistItem = async (item: VideoChecklistItem) => {
    if (!video) return;

    const nextCompleted = !item.is_completed;
    setVideo((prev) =>
      prev
        ? {
          ...prev,
          checklist_items: (prev.checklist_items || []).map((i: any) =>
            i.id === item.id ? { ...i, is_completed: nextCompleted } : i
          ),
        }
        : null
    );

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_completed: nextCompleted }),
          credentials: "include",
        }
      );

      if (!response.ok) {
        setVideo((prev) =>
          prev
            ? {
              ...prev,
              checklist_items: (prev.checklist_items || []).map((i: any) =>
                i.id === item.id ? { ...i, is_completed: item.is_completed } : i
              ),
            }
            : null
        );
        toast({ title: "Failed to update", variant: "destructive" });
      }
    } catch (error) {
      console.error("Error toggling checklist item:", error);
      setVideo((prev) =>
        prev
          ? {
            ...prev,
            checklist_items: (prev.checklist_items || []).map((i: any) =>
              i.id === item.id ? { ...i, is_completed: item.is_completed } : i
            ),
          }
          : null
      );
      toast({ title: "Failed to update", variant: "destructive" });
    }
  };

  const handleAssignChecklistItem = async (itemId: string, userId: string | null) => {
    if (!video) return;

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/stage-checklist/${itemId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ assigned_to: userId }),
          credentials: "include",
        }
      );

      if (response.ok) {
        handleVideoUpdated();
      }
    } catch (error) {
      console.error("Error assigning checklist item:", error);
    }
  };

  const handleAddChecklistItem = async (headerId: string) => {
    const itemText = newChecklistItem[headerId]?.trim();
    if (!video || !itemText) return;
    if (checklistAddInFlightRef.current.has(headerId)) return;
    checklistAddInFlightRef.current.add(headerId);

    const stageName = video.status || "default";
    const stageItemsSorted = sortChecklistItemsByOrder(
      (video.checklist_items || []).filter((i) => i.stage_name === stageName),
    );
    const { targetOrder, sendAfterHeaderId } = computeChecklistInsertTargetOrder(
      stageItemsSorted,
      headerId,
    );

    const now = new Date().toISOString();
    const optimisticId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticItem: VideoChecklistItem = {
      id: optimisticId,
      video_id: video.id,
      title: itemText,
      is_completed: false,
      order_index: targetOrder,
      is_header: false,
      stage_name: stageName,
      created_at: now,
      updated_at: now,
    };

    setNewChecklistItem((prev) => ({ ...prev, [headerId]: "" }));
    fetchSeqRef.current += 1;
    setVideo((prev) => {
      if (!prev) return null;
      const shifted = applyChecklistOrderShiftForStage(
        prev.checklist_items || [],
        stageName,
        targetOrder,
      );
      return {
        ...prev,
        checklist_items: sortChecklistItemsByOrder([...shifted, optimisticItem]),
      };
    });
    setIsAddingChecklistItem((prev) => ({ ...prev, [headerId]: false }));

    try {
      const payload: Record<string, string | boolean> = {
        title: itemText,
        stage_name: stageName,
      };
      if (sendAfterHeaderId) {
        payload.after_header_id = headerId;
      }

      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          credentials: "include",
        }
      );

      if (response.ok) {
        const data = await response.json().catch(() => null);
        const serverItem = (() => {
          if (!data || typeof data !== "object") return null;
          const o = data as Record<string, unknown>;
          if (typeof o.error === "string") return null;
          const nested = o.data;
          const fromNested =
            nested && typeof nested === "object"
              ? (nested as Record<string, unknown>).checklist_item ??
              (nested as Record<string, unknown>).item
              : null;
          const wrapped =
            o.checklist_item ??
            o.item ??
            (fromNested && typeof fromNested === "object" ? fromNested : null);
          if (
            wrapped &&
            typeof wrapped === "object" &&
            typeof (wrapped as { id?: unknown }).id === "string"
          ) {
            return wrapped;
          }
          if (typeof o.id === "string") return data;
          return null;
        })();

        if (serverItem) {
          setVideo((prev) =>
            prev
              ? {
                ...prev,
                checklist_items: sortChecklistItemsByOrder(
                  (prev.checklist_items || []).map((i) =>
                    i.id === optimisticId
                      ? { ...i, ...(serverItem as Partial<VideoChecklistItem>) }
                      : i,
                  ),
                ),
              }
              : null
          );
          const st = serverItem as { title?: string; id?: string };
          appendOptimisticChecklistActivity(
            String(st.title ?? itemText),
            st.id ?? null,
          );
        }
        setActivityRefreshKey((k) => k + 1);
        queueMicrotask(() => {
          onSuccess?.();
        });
      } else {
        setVideo((prev) =>
          prev
            ? {
              ...prev,
              checklist_items: (prev.checklist_items || []).filter((i) => i.id !== optimisticId),
            }
            : null
        );
        setNewChecklistItem((prev) => ({ ...prev, [headerId]: itemText }));
        void fetchVideo();
      }
    } catch (error) {
      console.error("Error adding checklist item:", error);
      setVideo((prev) =>
        prev
          ? {
            ...prev,
            checklist_items: (prev.checklist_items || []).filter((i) => i.id !== optimisticId),
          }
          : null
      );
      setNewChecklistItem((prev) => ({ ...prev, [headerId]: itemText }));
      void fetchVideo();
    } finally {
      checklistAddInFlightRef.current.delete(headerId);
      setIsAddingChecklistItem((prev) => ({ ...prev, [headerId]: false }));
    }
  };

  const handleDeleteChecklistItem = async (itemId: string) => {
    if (!video) return;

    const snapshot = [...(video.checklist_items || [])];
    const removed = snapshot.find((i) => i.id === itemId);
    setVideo((prev) =>
      prev
        ? {
          ...prev,
          checklist_items: (prev.checklist_items || []).filter((i) => i.id !== itemId),
        }
        : null,
    );

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/checklist/${itemId}`,
        { method: "DELETE", credentials: "include" },
      );

      if (response.ok) {
        if (removed && String(removed.title || "").trim()) {
          appendOptimisticActivity({
            action_type: "delete_checklist_item",
            entity_type: "video_checklist_items",
            entity_id: itemId,
            details: { title: removed.title },
          });
        }
        setActivityRefreshKey((k) => k + 1);
        queueMicrotask(() => {
          onSuccess?.();
        });
        void fetchVideo();
      } else {
        setVideo((prev) =>
          prev ? { ...prev, checklist_items: snapshot } : null,
        );
        toast({ title: "Failed to delete task", variant: "destructive" });
      }
    } catch (error) {
      console.error("Error deleting checklist item:", error);
      setVideo((prev) => (prev ? { ...prev, checklist_items: snapshot } : null));
      toast({ title: "Failed to delete task", variant: "destructive" });
    }
  };

  const handleDeleteChecklist = (header: VideoChecklistItem | null, items: VideoChecklistItem[]) => {
    setPendingChecklistDelete({ header, items });
  };

  const confirmDeleteChecklist = async () => {
    if (!video || !pendingChecklistDelete) return;

    const { header, items } = pendingChecklistDelete;
    const allIds = [...items.map((i) => i.id), ...(header ? [header.id] : [])];
    const idSet = new Set(allIds);
    const checklistSnapshot = [...(video.checklist_items || [])];
    const videoIdForDelete = video.id;

    setIsDeletingChecklist(true);
    setPendingChecklistDelete(null);
    setVideo((prev) =>
      prev
        ? {
          ...prev,
          checklist_items: (prev.checklist_items || []).filter((i) => !idSet.has(i.id)),
        }
        : null,
    );

    try {
      const responses = await Promise.all(
        allIds.map((id) =>
          apiFetch(
            `/api/projects/${projectId}/videos/${videoIdForDelete}/checklist/${id}`,
            { method: "DELETE", credentials: "include" },
          ),
        ),
      );
      for (let i = 0; i < responses.length; i++) {
        if (!responses[i].ok) {
          throw new Error(`Delete failed for item ${allIds[i]}`);
        }
      }
      const deletedRows = [...items, ...(header ? [header] : [])];
      appendOptimisticActivities(
        deletedRows
          .filter((row) => String(row.title || "").trim())
          .map((row) => ({
            action_type: "delete_checklist_item" as const,
            entity_type: "video_checklist_items",
            entity_id: row.id,
            details: { title: row.title },
          })),
      );
      setActivityRefreshKey((k) => k + 1);
      queueMicrotask(() => {
        onSuccess?.();
      });
      void fetchVideo();
      toast({ title: "Checklist deleted" });
    } catch (error) {
      console.error("Error deleting checklist:", error);
      setVideo((prev) =>
        prev ? { ...prev, checklist_items: checklistSnapshot } : null,
      );
      toast({ title: "Failed to delete checklist", variant: "destructive" });
    } finally {
      setIsDeletingChecklist(false);
    }
  };

  const handleAddFinancial = async () => {
    if (!video || !newFinancial.category || !newFinancial.amount) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/financials`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: newFinancial.type,
            category: newFinancial.category,
            amount: parseFloat(newFinancial.amount),
            description: newFinancial.description || undefined,
          }),
          credentials: "include",
        }
      );

      if (response.ok) {
        setNewFinancial({
          type: "income",
          category: "",
          amount: "",
          description: "",
        });
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record added",
        });
      }
    } catch (error) {
      console.error("Error adding financial:", error);
      toast({
        title: "Error",
        description: "Failed to add financial record",
        variant: "destructive",
      });
    }
  };

  const handleEditFinancial = (financial: VideoFinancial) => {
    setEditingFinancial(financial);
    setNewFinancial({
      type: financial.type,
      category: financial.category,
      amount: financial.amount.toString(),
      description: financial.description || "",
    });
  };

  const handleUpdateFinancial = async () => {
    if (!video || !editingFinancial || !newFinancial.category || !newFinancial.amount) {
      toast({
        title: "Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/financials/${editingFinancial.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: newFinancial.type,
            category: newFinancial.category,
            amount: parseFloat(newFinancial.amount),
            description: newFinancial.description || undefined,
          }),
          credentials: "include",
        }
      );

      if (response.ok) {
        setNewFinancial({
          type: "income",
          category: "",
          amount: "",
          description: "",
        });
        setEditingFinancial(null);
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record updated",
        });
      }
    } catch (error) {
      console.error("Error updating financial:", error);
      toast({
        title: "Error",
        description: "Failed to update financial record",
        variant: "destructive",
      });
    }
  };

  const handleDeleteFinancial = async (financialId: string) => {
    if (!video) return;

    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${video.id}/financials/${financialId}`,
        { method: "DELETE", credentials: "include" }
      );

      if (response.ok) {
        handleVideoUpdated();
        toast({
          title: "Success",
          description: "Financial record deleted",
        });
      }
    } catch (error) {
      console.error("Error deleting financial:", error);
      toast({
        title: "Error",
        description: "Failed to delete financial record",
        variant: "destructive",
      });
    }
  };

  const handleCancelEdit = () => {
    setEditingFinancial(null);
    setNewFinancial({
      type: "income",
      category: "",
      amount: "",
      description: "",
    });
  };

  const handleDeleteVideo = async () => {
    if (!video) return;

    try {
      setIsDeleting(true);
      const response = await apiFetch(`/api/projects/${projectId}/videos/${video.id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (response.ok) {
        removeKanbanVideoFromCache(queryClient, projectId, video.id);
        toast({ title: "Card deleted" });
        setShowDeleteConfirm(false);
        onOpenChange(false);
        onSuccess();
      } else {
        toast({ title: "Failed to delete card", variant: "destructive" });
      }
    } catch (error) {
      console.error("Error deleting video:", error);
      toast({ title: "Failed to delete card", variant: "destructive" });
    } finally {
      setIsDeleting(false);
    }
  };

  const calculateFinancialSummary = () => {
    if (!video?.financials) return { income: 0, expenses: 0, net: 0 };

    const income = video.financials
      .filter((f) => f.type === "income")
      .reduce((sum, f) => sum + Number(f.amount), 0);

    const expenses = video.financials
      .filter((f) => f.type === "expense")
      .reduce((sum, f) => sum + Number(f.amount), 0);

    return { income, expenses, net: income - expenses };
  };

  const financialSummary = video ? calculateFinancialSummary() : { income: 0, expenses: 0, net: 0 };
  const currentStageItems = sortChecklistItemsByOrder(
    video?.checklist_items?.filter((i: any) => i.stage_name === video.status) || [],
  );
  const currentStageTaskItems = currentStageItems.filter((i: any) => !i.is_header);
  const completedItems = currentStageTaskItems.filter((i) => i.is_completed).length;
  const totalItems = currentStageTaskItems.length;

  const hasChecklist = currentStageItems.length > 0;
  const hasAttachments = video?.attachments && video.attachments.length > 0;

  const currentStage = stages.find((s) => s.name === video?.status);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[880px] max-h-[85vh] overflow-hidden p-0 gap-0 border-gray-200 rounded-xl shadow-xl [&>button.absolute]:hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{video?.title || "Loading card..."}</DialogTitle>
          <DialogDescription>Video detail modal</DialogDescription>
        </DialogHeader>

        {!video ? (
          <div className="flex min-h-0 flex-col max-h-[85vh]">
            {/* Header skeleton */}
            <div className="px-6 pt-5 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="h-8 w-24 bg-gray-100 rounded-full animate-pulse" />
                <div className="h-7 w-48 bg-gray-100 rounded-lg animate-pulse" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              <div className="flex">
                {/* Left column skeleton */}
                <div className="flex-1 p-6 space-y-6">
                  {/* Properties card */}
                  <div className="bg-gray-50/80 rounded-xl border border-gray-100 p-4 space-y-3">
                    <div className="flex gap-2">
                      {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-8 w-20 bg-gray-200/60 rounded-md animate-pulse" />
                      ))}
                    </div>
                    <div className="h-4 w-32 bg-gray-200/60 rounded animate-pulse" />
                    <div className="h-4 w-20 bg-gray-200/60 rounded animate-pulse" />
                  </div>
                  {/* Checklist skeleton */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="h-3 w-20 bg-gray-200/60 rounded animate-pulse" />
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-1.5 bg-gray-200 rounded-full animate-pulse" />
                        <div className="h-3 w-8 bg-gray-200/60 rounded animate-pulse" />
                      </div>
                    </div>
                    <div className="bg-gray-50/80 rounded-xl border border-gray-100 overflow-hidden">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="flex items-center gap-3 py-2.5 px-3 border-b border-gray-100 last:border-0">
                          <div className="w-[18px] h-[18px] rounded border-2 border-gray-200 animate-pulse" />
                          <div className="h-3.5 bg-gray-200/60 rounded animate-pulse" style={{ width: `${50 + i * 15}%` }} />
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* Attachments skeleton */}
                  <div>
                    <div className="h-3 w-24 bg-gray-200/60 rounded animate-pulse mb-3" />
                    <div className="h-28 bg-gray-50/80 rounded-xl border border-gray-100 border-dashed animate-pulse" />
                  </div>
                </div>
                {/* Right column skeleton */}
                <div className="w-[340px] border-l border-gray-100 bg-gray-50/50 shrink-0 p-5 space-y-4">
                  <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                    <div className="flex-1 h-7 bg-white rounded-md animate-pulse" />
                    <div className="flex-1 h-7 bg-transparent rounded-md" />
                  </div>
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex gap-2.5">
                      <div className="h-6 w-6 rounded-full bg-gray-200/60 animate-pulse shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-3/4 bg-gray-200/60 rounded animate-pulse" />
                        <div className="h-2.5 w-1/4 bg-gray-200/60 rounded animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-col max-h-[85vh]">
            {/* Header */}
            <div className="px-6 pt-5 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                {/* Status pill */}
                <div className="relative shrink-0">
                  {stages.length > 0 ? (
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-sm transition-all ${video.completed_at
                            ? "border-green-200 bg-green-50 hover:bg-green-100"
                            : "border-gray-200 bg-white hover:bg-gray-50"
                            }`}
                        >
                          {video.completed_at && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-600 fill-green-100" />
                          )}
                          <span className={`text-[12px] font-medium ${video.completed_at ? "text-green-700" : "text-gray-700"}`}>{video.status}</span>
                          <ChevronDown className={`h-3.5 w-3.5 ${video.completed_at ? "text-green-400" : "text-gray-400"}`} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" side="bottom" className="min-w-[180px]">
                        {stages.map((stage) => (
                          <DropdownMenuItem
                            key={stage.id}
                            disabled={video.status === stage.name}
                            className="text-[13px] gap-2.5"
                            onSelect={() => {
                              if (video.status !== stage.name) {
                                handleStatusChange(stage.name, stage.id);
                              }
                            }}
                          >
                            <span className="text-gray-700 flex-1">{stage.name}</span>
                            {video.status === stage.name && (
                              <Check className="h-4 w-4 text-blue-500 shrink-0" />
                            )}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <div
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-sm ${video.completed_at
                        ? "border-green-200 bg-green-50"
                        : "border-gray-200 bg-white"
                        }`}
                    >
                      {video.completed_at && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-green-600 fill-green-100" />
                      )}
                      <span className={`text-[12px] font-medium ${video.completed_at ? "text-green-700" : "text-gray-700"}`}>{video.status}</span>
                    </div>
                  )}
                </div>

                {/* Title */}
                {isEditingTitle ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <input
                      ref={titleInputRef}
                      value={editingTitleValue}
                      onChange={(e) => setEditingTitleValue(e.target.value)}
                      onBlur={(e) => {
                        if (isSavingTitle) return;
                        const related = e.relatedTarget as HTMLElement | null;
                        if (related?.dataset.titleCancel) {
                          setEditingTitleValue(video.title);
                          setIsEditingTitle(false);
                          return;
                        }
                        handleTitleSave();
                      }}
                      onKeyDown={(e) => {
                        if (isSavingTitle) return;
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleTitleSave();
                        }
                        if (e.key === "Escape") {
                          setEditingTitleValue(video.title);
                          setIsEditingTitle(false);
                        }
                      }}
                      disabled={isSavingTitle}
                      aria-busy={isSavingTitle}
                      className="w-[360px] max-w-full text-[20px] font-semibold text-gray-900 leading-tight bg-blue-50/60 border-2 border-blue-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none rounded-lg px-2.5 py-1 shadow-sm disabled:opacity-70 disabled:cursor-wait"
                      placeholder="Enter title..."
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => void handleTitleSave()}
                      disabled={isSavingTitle}
                      className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition-colors shrink-0 disabled:opacity-50 disabled:pointer-events-none"
                      aria-label={isSavingTitle ? "Saving title…" : "Save title"}
                    >
                      {isSavingTitle ? (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.5} />
                      ) : (
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                      )}
                    </button>
                    <button
                      type="button"
                      data-title-cancel
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (isSavingTitle) return;
                        setEditingTitleValue(video.title);
                        setIsEditingTitle(false);
                      }}
                      disabled={isSavingTitle}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div
                    className="inline-flex items-center gap-1.5 group/title rounded-lg px-2.5 py-1 cursor-text hover:bg-gray-100 transition-colors min-w-0 max-w-[420px]"
                    onClick={() => {
                      if (!previewMode) {
                        setEditingTitleValue(video.title);
                        setIsEditingTitle(true);
                      }
                    }}
                  >
                    <h1 className="text-[20px] font-semibold text-gray-900 leading-tight truncate min-w-0">
                      {video.title}
                    </h1>
                    {!previewMode && (
                      <Pencil className="h-3.5 w-3.5 text-gray-300 group-hover/title:text-gray-500 opacity-0 group-hover/title:opacity-100 transition-all shrink-0" />
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-1 shrink-0 ml-auto">
                  {onOpenInBoard && (
                    <button
                      onClick={() => onOpenInBoard()}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
                    >
                      Open in Board &rarr;
                    </button>
                  )}
                  {!previewMode && (
                    <>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          {!video?.completed_at && (!can || can("board_complete_video")) && (
                            <>
                              <DropdownMenuItem onClick={() => setShowCompletionModal(true)}>
                                <CheckCircle2 className="h-4 w-4 mr-2" />
                                Mark as complete
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                            </>
                          )}
                          {(!can || can("board_delete_video")) && (
                            <DropdownMenuItem
                              onClick={() => setShowDeleteConfirm(true)}
                              className="text-red-600 focus:text-red-600 focus:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  )}
                  <button
                    onClick={() => onOpenChange(false)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Main Content Area */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="flex items-stretch">
                {/* Left Column - Main Content */}
                <div className="flex-1 p-6 space-y-6">
                  {/* Properties Card with Description */}
                  <div className="bg-gray-50/80 rounded-xl border border-gray-100 p-4">
                    <VideoMetadataSection
                      projectId={projectId}
                      videoId={video.id}
                      videoTitle={video.title}
                      dueDate={video.due_date}
                      currentStatus={video.status}
                      onUpdate={handleVideoUpdated}
                      onAssigneesUpdated={handleAssigneesSynced}
                      onLabelsSynced={handleLabelsSynced}
                      onChecklistCreated={(item) => {
                        fetchSeqRef.current += 1;
                        setVideo((prev) =>
                          prev
                            ? {
                              ...prev,
                              checklist_items: [...(prev.checklist_items || []), item],
                            }
                            : null
                        );
                        appendOptimisticChecklistActivity(
                          String((item as { title?: string })?.title ?? ""),
                          (item as { id?: string })?.id ?? null,
                        );
                        setActivityRefreshKey((k) => k + 1);
                      }}
                      can={can}
                      initialAssignedLabels={video.labels as any[] | null}
                      initialAssignees={video.assignees as any[] | null}
                      initialTeamMembers={teamMembers}
                    />

                    {/* Description row */}
                    <div className="flex items-start min-h-[28px] mt-2 pt-2 border-t border-gray-200/60">
                      <span className="text-[12px] text-gray-500 w-[72px] shrink-0 pt-2 leading-5">
                        Description
                      </span>
                      <div className="flex-1 min-w-0">
                        {isEditingDescription ? (
                          <div className="space-y-2 min-w-0">
                            <Textarea
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                              onBlur={() => {
                                if (isUpdatingDescription) return;
                                setIsEditingDescription(false);
                                setDescription(video.description || "");
                              }}
                              placeholder="Add a description..."
                              rows={2}
                              className="min-w-0 w-full resize-none px-2 py-2 text-[13px] border-gray-200 bg-white shadow-sm focus:border-gray-300 focus:ring-gray-300 whitespace-pre-wrap wrap-anywhere"
                              disabled={isUpdatingDescription}
                              autoFocus
                            />
                            <div className="flex justify-end">
                              <button
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleUpdateDescription();
                                }}
                                disabled={isUpdatingDescription}
                                className="px-3 py-1.5 text-[11px] font-medium bg-gray-900 text-white rounded-md hover:bg-gray-800 transition-colors"
                              >
                                {isUpdatingDescription ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    Saving...
                                  </span>
                                ) : (
                                  "Save"
                                )}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className="min-w-0 max-w-full text-[13px] text-gray-700 leading-relaxed px-2 py-2 rounded-md cursor-text hover:bg-white transition-colors whitespace-pre-wrap wrap-anywhere"
                            onClick={() => setIsEditingDescription(true)}
                          >
                            {video.description ? (
                              video.description
                            ) : (
                              <span className="text-gray-400">None</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Checklists */}
                  {hasChecklist && (() => {
                    // Group items by header: items between two headers belong to the preceding header
                    const groups: { header: VideoChecklistItem | null; items: VideoChecklistItem[] }[] = [];
                    let currentGroup: { header: VideoChecklistItem | null; items: VideoChecklistItem[] } = { header: null, items: [] };

                    for (const item of currentStageItems) {
                      if ((item as any).is_header) {
                        if (currentGroup.header || currentGroup.items.length > 0) {
                          groups.push(currentGroup);
                        }
                        currentGroup = { header: item, items: [] };
                      } else {
                        currentGroup.items.push(item);
                      }
                    }
                    if (currentGroup.header || currentGroup.items.length > 0) {
                      groups.push(currentGroup);
                    }

                    return (
                      <div className="space-y-5">
                        {groups.map((group) => {
                          const headerId = group.header?.id || "default";
                          const groupTitle = group.header?.title || "Checklist";
                          const groupCompleted = group.items.filter((i) => i.is_completed).length;
                          const groupTotal = group.items.length;

                          return (
                            <div key={headerId}>
                              <div className="flex items-center justify-between mb-3 group/header">
                                <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                                  {groupTitle}
                                </h3>
                                <div className="flex items-center gap-2">
                                  {groupTotal > 0 && (
                                    <>
                                      <div className="w-24 bg-gray-200 rounded-full h-1.5">
                                        <div
                                          className="bg-blue-500 h-1.5 rounded-full transition-all duration-300"
                                          style={{ width: `${(groupCompleted / groupTotal) * 100}%` }}
                                        />
                                      </div>
                                      <span className="text-[11px] text-gray-500 font-medium tabular-nums">
                                        {groupCompleted}/{groupTotal}
                                      </span>
                                    </>
                                  )}
                                  {!previewMode && (
                                    <button
                                      onClick={() => handleDeleteChecklist(group.header, group.items)}
                                      className="p-1 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover/header:opacity-100 transition-all"
                                      title="Delete checklist"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="bg-gray-50/80 rounded-xl border border-gray-100 overflow-hidden">
                                <div className="divide-y divide-gray-100">
                                  {group.items.map((item) => (
                                    <div
                                      key={item.id}
                                      className="flex items-center gap-3 py-2.5 px-3 hover:bg-white group/item transition-colors"
                                    >
                                      <button
                                        onClick={() => handleToggleChecklistItem(item)}
                                        className="shrink-0"
                                      >
                                        <div className={`w-[18px] h-[18px] rounded flex items-center justify-center transition-all ${item.is_completed
                                          ? 'bg-blue-500'
                                          : 'border-2 border-gray-300 hover:border-blue-400'
                                          }`}>
                                          {item.is_completed && (
                                            <Check className="h-3 w-3 text-white stroke-3" />
                                          )}
                                        </div>
                                      </button>
                                      <span
                                        className={`text-[13px] flex-1 ${item.is_completed ? "line-through text-gray-400" : "text-gray-700"
                                          }`}
                                      >
                                        {item.title}
                                      </span>
                                      {!previewMode && (
                                        <button
                                          onClick={() => handleDeleteChecklistItem(item.id)}
                                          className="p-1.5 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover/item:opacity-100 transition-all"
                                          title="Remove task"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>

                                {group.items.length === 0 && (
                                  <div className="text-center py-6">
                                    <p className="text-[12px] text-gray-400">No tasks yet</p>
                                  </div>
                                )}

                                {!previewMode && (
                                  <div className="flex items-center gap-2 p-3 bg-white border-t border-gray-100">
                                    <Input
                                      placeholder="Add a task..."
                                      value={newChecklistItem[headerId] || ""}
                                      onChange={(e) =>
                                        setNewChecklistItem((prev) => ({ ...prev, [headerId]: e.target.value }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          handleAddChecklistItem(headerId);
                                        }
                                      }}
                                      className="h-8 text-[13px] bg-gray-50 border-gray-200 placeholder:text-gray-400 focus:bg-white flex-1"
                                    />
                                    <Button
                                      onClick={() => handleAddChecklistItem(headerId)}
                                      disabled={!newChecklistItem[headerId]?.trim() || !!isAddingChecklistItem[headerId]}
                                      size="sm"
                                      className="h-8 px-3 bg-gray-900 hover:bg-gray-800 text-white disabled:bg-gray-200 disabled:text-gray-400"
                                    >
                                      {isAddingChecklistItem[headerId] ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Plus className="h-3.5 w-3.5" />
                                      )}
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Attachments */}
                  <div>
                    <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-3">
                      Attachments
                    </h3>
                    <VideoAttachmentsTab
                      projectId={projectId}
                      // Prefer the fetched video id (may differ from initial prop during modal open).
                      videoId={video?.id || videoId || ""}
                      videoTitle={video.title}
                      boardName={boardName}
                      initialAttachments={video.attachments}
                      previewMode={previewMode}
                      onChange={(detail) => {
                        if (detail?.kind === "attachment_added" && detail.fileName) {
                          appendOptimisticActivity({
                            action_type: "add_attachment",
                            entity_type: "video_attachments",
                            details: { name: detail.fileName },
                          });
                        }
                        handleVideoUpdated();
                      }}
                    />
                  </div>
                </div>

                {/* Right Column - Activity / Comments + Attachment Preview */}
                <div className="flex w-[340px] min-h-0 shrink-0 flex-col self-stretch border-l border-gray-100 bg-gray-50/50">
                  {/* Tab Header */}
                  <div className="px-5 pt-4 pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
                      <button
                        type="button"
                        onClick={() => setActiveRightTab("comments")}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-all ${activeRightTab === "comments"
                          ? "bg-white text-gray-900 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                          }`}
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                        </svg>
                        Comments
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRightTab("activity")}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-all ${activeRightTab === "activity"
                          ? "bg-white text-gray-900 shadow-sm"
                          : "text-gray-500 hover:text-gray-700"
                          }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        Activity
                      </button>
                    </div>
                  </div>

                  {/* Tab Content — flex column so Activity/Comments fill height and scroll inside */}
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-5">
                    <VideoCommentsTab
                      projectId={projectId}
                      videoId={video?.id || videoId || ""}
                      onChange={handleVideoUpdated}
                      mode={activeRightTab}
                      activityRefreshKey={activityRefreshKey}
                      teamMembers={teamMembers}
                      viewerProfile={activityViewerProfile ?? undefined}
                      initialComments={video.comments}
                      initialActivity={video.activity}
                      optimisticActivityAppend={activityOptimisticAppend}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </DialogContent>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent className="sm:max-w-[400px] p-0 gap-0 border-[#E4E7EB] rounded-2xl shadow-2xl">
          <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
              <Trash2 className="h-4 w-4 text-red-500" />
            </div>
            <div className="flex-1 min-w-0">
              <AlertDialogTitle className="text-base font-semibold text-gray-900">Delete card</AlertDialogTitle>
              <AlertDialogDescription className="text-xs text-gray-500 mt-0.5">
                This action cannot be undone
              </AlertDialogDescription>
            </div>
          </div>
          <div className="px-5 py-4">
            <p className="text-sm text-gray-600">
              Are you sure you want to permanently delete <span className="font-medium text-gray-900">&quot;{video?.title}&quot;</span>?
            </p>
          </div>
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 rounded-b-2xl">
            <AlertDialogCancel
              disabled={isDeleting}
              className="border-0 shadow-none"
            >
              Cancel
            </AlertDialogCancel>
            <Button
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700 shadow-sm"
              onClick={handleDeleteVideo}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Delete card
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Checklist Confirmation — AlertDialog so overlay (z-250) stacks above parent card Dialog (z-210) */}
      <AlertDialog
        open={!!pendingChecklistDelete}
        onOpenChange={(next) => {
          if (!next) setPendingChecklistDelete(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-[400px] p-0 gap-0 border-gray-200 rounded-xl shadow-xl">
          <AlertDialogHeader className="px-5 pt-5 pb-0">
            <AlertDialogTitle className="text-base font-semibold text-gray-900">Delete checklist</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-gray-500 mt-1">
              Are you sure you want to delete &apos;{pendingChecklistDelete?.header?.title || "Checklist"}&apos;
              {(pendingChecklistDelete?.items.length ?? 0) > 0
                ? ` and its ${pendingChecklistDelete?.items.length} task${pendingChecklistDelete?.items.length === 1 ? "" : "s"}`
                : ""}
              ? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-5 py-4 flex justify-end gap-2">
            <AlertDialogCancel
              disabled={isDeletingChecklist}
              className="border-0 shadow-none"
            >
              Cancel
            </AlertDialogCancel>
            <Button
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700 shadow-sm"
              onClick={confirmDeleteChecklist}
              disabled={isDeletingChecklist}
            >
              {isDeletingChecklist && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Delete
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      {/* Completion Modal */}
      {video && (
        <VideoCompletionModal
          open={showCompletionModal}
          onOpenChange={setShowCompletionModal}
          projectId={projectId}
          videoId={video.id}
          videoTitle={video.title}
          currentAssignees={video.assignees}
          onComplete={() => {
            setShowCompletionModal(false);
            onOpenChange(false);
            onSuccess();
          }}
        />
      )}
    </Dialog>
  );
}