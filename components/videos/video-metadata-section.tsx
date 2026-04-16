"use client";

import { useState, useEffect, useRef, useLayoutEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage as RadixAvatarImage } from "@/components/ui/avatar";
import { AvatarImage as UserAvatarImage } from "@/components/ui/avatar-image";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { Tag, User, Calendar, Plus, X, Check, CheckCircle2, Loader2, Palette, Pencil, Trash2 } from "lucide-react";
import { VideoLabel, VideoAssignee } from "@/lib/types/video.types";
import { getAvatarInitials } from "@/lib/utils/user";

export type VideoAssigneesSyncMeta =
  | { kind: "add"; userId: string; memberName: string | null }
  | { kind: "remove"; userId: string; memberName: string | null };

export type VideoLabelsSyncMeta =
  | { kind: "add"; labelId: string; labelName: string | null }
  | { kind: "remove"; labelId: string; labelName: string | null };

function memberDisplayNameFromAssignee(a: VideoAssignee | undefined): string | null {
  if (!a?.user) return null;
  return a.user.full_name || a.user.email || null;
}

/** Native color inputs leave padding + a dark swatch border; wrapper + these classes fill the frame. */
const LABEL_COLOR_INPUT_FRAME =
  "relative h-8 w-8 shrink-0 overflow-hidden rounded-md border border-[#E4E7EB]";
const LABEL_COLOR_INPUT_CLASS =
  "absolute inset-0 h-full w-full cursor-pointer border-0 p-0 appearance-none bg-transparent disabled:cursor-not-allowed disabled:opacity-50 [&::-webkit-color-swatch-wrapper]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-none [&::-moz-color-swatch]:border-0 [&::-moz-color-swatch]:rounded-none";

const LABEL_COLOR_PRESETS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#6b7280",
] as const;

function normalizeLabelHex(raw: string | undefined): string {
  const t = (raw ?? "").trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(t)) return t.toLowerCase();
  if (/^#[0-9A-Fa-f]{3}$/.test(t)) {
    const r = t[1]!;
    const g = t[2]!;
    const b = t[3]!;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return "#6b7280";
}

/** Project label id from assigned-label payload (flattened from GET labels vs nested from video details). */
function assignedProjectLabelId(al: {
  id?: string;
  label_id?: string;
  label?: { id?: string } | null;
}): string | undefined {
  return al.label_id ?? al.label?.id ?? al.id;
}

interface VideoMetadataSectionProps {
  projectId: string;
  videoId: string;
  /** Video title for "task assigned" notification. */
  videoTitle?: string;
  dueDate?: string;
  /** Current video status (e.g. "todo") so new checklist items appear in the current stage. */
  currentStatus?: string;
  onUpdate: () => void;
  /**
   * Lightweight callback for checklist header creation.
   * Receives the server-returned item so the parent can optimistically update
   * without a full board refresh or video re-fetch.
   */
  onChecklistCreated?: (item: any) => void;
  /**
   * Called after assignee add/remove succeeds with the canonical list (for kanban + modal sync
   * without a full board refetch).
   */
  onAssigneesUpdated?: (assignees: VideoAssignee[], meta?: VideoAssigneesSyncMeta) => void;
  /**
   * After label assign/remove on this card: sync modal + kanban cache without refetching the full board
   * or video details (avoids slow /kanban + /details on every toggle).
   */
  onLabelsSynced?: (assignedLabels: any[], meta: VideoLabelsSyncMeta) => void;
  /** Permission check; when not provided, all sections are shown. */
  can?: (permission: string) => boolean;
  /** Optional pre-fetched data to avoid duplicate requests on first load. */
  initialAssignedLabels?: any[] | null;
  initialAssignees?: VideoAssignee[] | null;
  initialTeamMembers?: any[] | null;
}

export function VideoMetadataSection({
  projectId,
  videoId,
  videoTitle,
  dueDate,
  currentStatus,
  onUpdate,
  onChecklistCreated,
  onAssigneesUpdated,
  onLabelsSynced,
  can = () => true,
  initialAssignedLabels,
  initialAssignees,
  initialTeamMembers,
}: VideoMetadataSectionProps) {
  const [labels, setLabels] = useState<VideoLabel[] | null>(null);
  const [isLabelsPopoverOpen, setIsLabelsPopoverOpen] = useState(false);
  const labelsTriggerRef = useRef<HTMLButtonElement>(null);
  const [labelsPortalContainer, setLabelsPortalContainer] = useState<HTMLElement | undefined>(undefined);

  useLayoutEffect(() => {
    if (!isLabelsPopoverOpen) {
      setLabelsPortalContainer(undefined);
      return;
    }
    const dialog = labelsTriggerRef.current?.closest('[role="dialog"]');
    setLabelsPortalContainer(dialog instanceof HTMLElement ? dialog : undefined);
  }, [isLabelsPopoverOpen]);
  const [assignedLabels, setAssignedLabels] = useState<any[] | null>(initialAssignedLabels ?? null);
  const [assignees, setAssignees] = useState<VideoAssignee[] | null>(initialAssignees ?? null);
  const [teamMembers, setTeamMembers] = useState<any[] | null>(initialTeamMembers ?? null);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#3b82f6");
  const [isCreatingLabel, setIsCreatingLabel] = useState(false);
  const [pendingLabelId, setPendingLabelId] = useState<string | null>(null);
  const [colorEditOpenFor, setColorEditOpenFor] = useState<string | null>(null);
  const [colorEditDraft, setColorEditDraft] = useState("#6b7280");
  const [nameEditOpenFor, setNameEditOpenFor] = useState<string | null>(null);
  const [nameEditDraft, setNameEditDraft] = useState("");
  const [updatingLabelId, setUpdatingLabelId] = useState<string | null>(null);
  const [labelPendingDelete, setLabelPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const [deletingLabelId, setDeletingLabelId] = useState<string | null>(null);
  const nameEditContainerRef = useRef<HTMLDivElement>(null);
  const nameEditInputRef = useRef<HTMLInputElement>(null);
  /** True while pointer targets Save — blur often fires with relatedTarget=null before mousedown (matches kanban column rename). */
  const nameEditCommitIntentRef = useRef(false);
  /** Project id for which `labels` is already loaded; avoids refetch on every card open. */
  const labelsProjectIdRef = useRef<string | null>(null);
  const labelsFetchAbortRef = useRef<AbortController | null>(null);
  const [checklistTitle, setChecklistTitle] = useState("Checklist");
  const [isChecklistPopoverOpen, setIsChecklistPopoverOpen] = useState(false);
  const [isCreatingChecklist, setIsCreatingChecklist] = useState(false);
  const [isUpdatingDueDate, setIsUpdatingDueDate] = useState(false);
  const [memberActionUserId, setMemberActionUserId] = useState<string | null>(null);
  const { toast } = useToast();

  // Labels list is only needed inside the Labels popover; don't block the modal on it.
  const isLoading = assignedLabels === null || assignees === null || teamMembers === null;

  useEffect(() => {
    labelsProjectIdRef.current = null;
    labelsFetchAbortRef.current?.abort();
    labelsFetchAbortRef.current = null;
    setLabels(null);
  }, [projectId]);

  useEffect(() => {
    fetchAllData();
  }, [projectId, videoId]);

  useEffect(() => {
    if (initialAssignedLabels) {
      setAssignedLabels(initialAssignedLabels);
    }
  }, [initialAssignedLabels]);

  useEffect(() => {
    if (initialAssignees) {
      setAssignees(initialAssignees);
    }
  }, [initialAssignees]);

  useEffect(() => {
    if (initialTeamMembers) {
      setTeamMembers(initialTeamMembers);
    }
  }, [initialTeamMembers]);

  const fetchAllData = async () => {
    const tasks: Promise<void>[] = [];

    // Prefetch project labels in parallel with card metadata so the Labels popover opens instantly.
    if (labelsProjectIdRef.current !== projectId) {
      tasks.push(fetchLabels());
    }
    if (!initialAssignedLabels) {
      tasks.push(fetchAssignedLabels());
    }
    if (!initialAssignees) {
      tasks.push(fetchAssignees());
    }
    if (!initialTeamMembers) {
      tasks.push(fetchTeamMembers());
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  };

  useEffect(() => {
    if (!isLabelsPopoverOpen) return;
    if (labelsProjectIdRef.current === projectId) return;
    void fetchLabels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLabelsPopoverOpen, projectId]);

  useEffect(() => {
    if (!nameEditOpenFor) return;
    nameEditCommitIntentRef.current = false;
    const id = window.setTimeout(() => {
      nameEditInputRef.current?.focus();
      nameEditInputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(id);
  }, [nameEditOpenFor]);

  const fetchLabels = async () => {
    const pid = projectId;
    labelsFetchAbortRef.current?.abort();
    const ac = new AbortController();
    labelsFetchAbortRef.current = ac;
    try {
      const response = await apiFetch(`/api/projects/${pid}/labels`, {
        credentials: "include",
        signal: ac.signal,
      });
      if (projectId !== pid) return;
      if (response.ok) {
        const data = await response.json();
        const rows = Array.isArray(data) ? data : [];
        setLabels(rows);
      } else {
        setLabels([]);
      }
      labelsProjectIdRef.current = pid;
    } catch (error: unknown) {
      const name = error instanceof Error ? error.name : "";
      if (name === "AbortError") return;
      if (projectId === pid) {
        setLabels([]);
        labelsProjectIdRef.current = pid;
      }
    }
  };

  const fetchAssignedLabels = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/labels`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setAssignedLabels(Array.isArray(data) ? data : Array.isArray(data?.labels) ? data.labels : []);
      } else {
        setAssignedLabels([]);
      }
    } catch (error) {
      setAssignedLabels([]);
    }
  };

  const fetchAssignees = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/assignees`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setAssignees(Array.isArray(data?.assignees) ? data.assignees : []);
      } else {
        setAssignees([]);
      }
    } catch (error) {
      setAssignees([]);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/team`, { credentials: "include" });
      if (response.ok) {
        const data = await response.json();
        setTeamMembers(data.members || []);
      } else {
        setTeamMembers([]);
      }
    } catch (error) {
      setTeamMembers([]);
    }
  };

  const handleCreateLabel = async () => {
    const name = newLabelName.trim();
    if (!name) {
      toast({
        title: "Enter a label name",
        description: "Type a name in the field above, then click Create.",
        variant: "destructive",
      });
      return;
    }

    const color = normalizeLabelHex(newLabelColor);

    setIsCreatingLabel(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color }),
        credentials: "include",
      });

      if (response.ok) {
        setNewLabelName("");
        const created = (await response.json().catch(() => null)) as
          | { id?: string; name?: string; color?: string; created_at?: string }
          | null;
        if (created?.id && typeof created.name === "string") {
          const row: VideoLabel = {
            id: created.id,
            project_id: projectId,
            name: created.name,
            color: typeof created.color === "string" ? created.color : "#6b7280",
            created_at: typeof created.created_at === "string" ? created.created_at : new Date().toISOString(),
          };
          setLabels((prev) => {
            const list = Array.isArray(prev) ? prev : [];
            if (list.some((l) => l.id === row.id)) return list;
            const next = [...list, row];
            next.sort((a, b) => a.name.localeCompare(b.name));
            return next;
          });
        } else {
          await fetchLabels();
        }
        toast({ title: "Label created" });
      } else {
        const text = await response.text();
        let description = "Run supabase-migrations/apply-labels.sql in Supabase SQL Editor. See APPLY_LABELS_MIGRATION.md.";
        try {
          const json = JSON.parse(text);
          if (json.error) description = json.error;
        } catch {
          if (text) description = text;
        }
        toast({
          title: "Could not create label",
          description,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Could not create label",
        description: error instanceof Error ? error.message : "Network or server error.",
        variant: "destructive",
      });
    } finally {
      setIsCreatingLabel(false);
    }
  };

  const handleSaveLabelColor = async (labelId: string) => {
    const color = normalizeLabelHex(colorEditDraft);
    if (updatingLabelId === labelId) return;
    setUpdatingLabelId(labelId);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/labels/${labelId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ color }),
        credentials: "include",
      });
      if (response.ok) {
        setColorEditOpenFor(null);
        const updated = (await response.json().catch(() => null)) as
          | { id?: string; name?: string; color?: string }
          | null;
        if (updated?.id) {
          setLabels((prev) => {
            if (!Array.isArray(prev)) return prev;
            return prev.map((l) =>
              l.id === labelId
                ? {
                    ...l,
                    color: typeof updated.color === "string" ? updated.color : l.color,
                    name: typeof updated.name === "string" ? updated.name : l.name,
                  }
                : l
            );
          });
        }
        onUpdate();
        toast({ title: "Label color updated" });
      } else {
        const text = await response.text();
        let description = "Could not update label.";
        try {
          const json = JSON.parse(text);
          if (json.message) description = json.message;
          else if (json.error) description = json.error;
        } catch {
          if (text) description = text;
        }
        toast({ title: "Could not update label", description, variant: "destructive" });
      }
    } catch (error) {
      toast({
        title: "Could not update label",
        description: error instanceof Error ? error.message : "Network or server error.",
        variant: "destructive",
      });
    } finally {
      setUpdatingLabelId(null);
    }
  };

  const handleSaveLabelName = async (labelId: string) => {
    const name = nameEditDraft.trim();
    if (!name) {
      toast({
        title: "Enter a label name",
        description: "Type a name, then press the check button or Enter.",
        variant: "destructive",
      });
      return;
    }
    const current = labels?.find((l) => l.id === labelId);
    if (current && name === current.name.trim()) {
      setNameEditOpenFor(null);
      return;
    }
    if (updatingLabelId === labelId) return;
    setUpdatingLabelId(labelId);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/labels/${labelId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
        credentials: "include",
      });
      if (response.ok) {
        setNameEditOpenFor(null);
        const updated = (await response.json().catch(() => null)) as
          | { id?: string; name?: string; color?: string }
          | null;
        if (updated?.id && typeof updated.name === "string") {
          setLabels((prev) => {
            if (!Array.isArray(prev)) return prev;
            const next = prev.map((l) =>
              l.id === labelId
                ? {
                    ...l,
                    name: updated.name!,
                    color: typeof updated.color === "string" ? updated.color : l.color,
                  }
                : l
            );
            next.sort((a, b) => a.name.localeCompare(b.name));
            return next;
          });
          setAssignedLabels((prev) => {
            if (!Array.isArray(prev)) return prev;
            return prev.map((al) => {
              if (assignedProjectLabelId(al) !== labelId) return al;
              const inner = al.label;
              if (inner && typeof inner === "object") {
                return {
                  ...al,
                  label: { ...inner, name: updated.name!, color: updated.color ?? inner.color },
                };
              }
              return al;
            });
          });
        }
        onUpdate();
        toast({ title: "Label renamed" });
      } else {
        const text = await response.text();
        let description = "Could not update label.";
        try {
          const json = JSON.parse(text);
          if (json.message) description = json.message;
          else if (json.error) description = json.error;
        } catch {
          if (text) description = text;
        }
        toast({ title: "Could not rename label", description, variant: "destructive" });
      }
    } catch (error) {
      toast({
        title: "Could not rename label",
        description: error instanceof Error ? error.message : "Network or server error.",
        variant: "destructive",
      });
    } finally {
      setUpdatingLabelId(null);
    }
  };

  const handleAddLabel = async (labelId: string) => {
    if (pendingLabelId) return;
    setPendingLabelId(labelId);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/labels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label_id: labelId }),
        credentials: "include",
      });

      if (response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          label?: { id?: string; video_id?: string; label_id?: string; created_at?: string };
        };
        const row = data.label;
        const projectLabel = labels?.find((l) => l.id === labelId);
        const labelName = projectLabel?.name ?? null;
        const assignment = {
          id: row?.id ?? `jl-${labelId}-${Date.now()}`,
          video_id: videoId,
          label_id: labelId,
          created_at: row?.created_at ?? new Date().toISOString(),
          label: projectLabel
            ? {
                id: projectLabel.id,
                project_id: projectId,
                name: projectLabel.name,
                color: projectLabel.color,
                created_at: (projectLabel as { created_at?: string }).created_at ?? "",
              }
            : {
                id: labelId,
                project_id: projectId,
                name: "",
                color: "#6b7280",
                created_at: "",
              },
        };
        setAssignedLabels((prev) => {
          const list = Array.isArray(prev) ? prev : [];
          if (list.some((al) => assignedProjectLabelId(al) === labelId)) return list;
          const next = [...list, assignment];
          queueMicrotask(() => {
            onLabelsSynced?.(next, { kind: "add", labelId, labelName });
          });
          return next;
        });
        if (!onLabelsSynced) {
          await fetchAssignedLabels();
          onUpdate();
        }
      } else {
        const data = await response.json().catch(() => ({}));
        toast({
          title: "Feature not available",
          description: (data?.error as string) || "Run supabase-migrations/apply-labels.sql in Supabase SQL Editor. See APPLY_LABELS_MIGRATION.md.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.log("Labels feature not available");
    } finally {
      setPendingLabelId(null);
    }
  };

  const handleRemoveLabel = async (labelId: string) => {
    if (pendingLabelId) return;
    setPendingLabelId(labelId);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/labels?labelId=${labelId}`,
        { method: "DELETE", credentials: "include" }
      );

      if (response.ok) {
        setAssignedLabels((prev) => {
          const list = Array.isArray(prev) ? prev : [];
          const hit = list.find((al) => assignedProjectLabelId(al) === labelId);
          const labelName = hit?.label?.name ?? hit?.name ?? null;
          const next = list.filter((al) => assignedProjectLabelId(al) !== labelId);
          queueMicrotask(() => {
            onLabelsSynced?.(next, { kind: "remove", labelId, labelName });
          });
          return next;
        });
        if (!onLabelsSynced) {
          await fetchAssignedLabels();
          onUpdate();
        }
      } else {
        toast({ title: "Failed to remove label", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to remove label", variant: "destructive" });
    } finally {
      setPendingLabelId(null);
    }
  };

  const handleConfirmDeleteProjectLabel = async () => {
    if (!labelPendingDelete) return;
    const { id: labelId, name: labelName } = labelPendingDelete;
    setDeletingLabelId(labelId);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/labels/${labelId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (response.ok) {
        setLabelPendingDelete(null);
        setColorEditOpenFor((prev) => (prev === labelId ? null : prev));
        setNameEditOpenFor((prev) => (prev === labelId ? null : prev));
        setLabels((prev) => (Array.isArray(prev) ? prev.filter((l) => l.id !== labelId) : prev));
        const wasAssigned = (Array.isArray(assignedLabels) ? assignedLabels : []).some(
          (al) => assignedProjectLabelId(al) === labelId
        );
        if (wasAssigned) {
          setAssignedLabels((prev) => {
            const list = Array.isArray(prev) ? prev : [];
            const next = list.filter((al) => assignedProjectLabelId(al) !== labelId);
            queueMicrotask(() => {
              onLabelsSynced?.(next, { kind: "remove", labelId, labelName });
            });
            return next;
          });
          if (!onLabelsSynced) {
            await fetchAssignedLabels();
          }
        }
        onUpdate();
        toast({ title: "Label deleted" });
      } else {
        const text = await response.text();
        let description = "Could not delete label.";
        try {
          const json = JSON.parse(text);
          if (json.message) description = json.message;
          else if (json.error) description = json.error;
        } catch {
          if (text) description = text;
        }
        toast({ title: "Could not delete label", description, variant: "destructive" });
      }
    } catch (error) {
      toast({
        title: "Could not delete label",
        description: error instanceof Error ? error.message : "Network or server error.",
        variant: "destructive",
      });
    } finally {
      setDeletingLabelId(null);
    }
  };

  const handleAddAssignee = async (userId: string) => {
    const previousAssignees = Array.isArray(assignees) ? assignees : [];
    const member = (Array.isArray(teamMembers) ? teamMembers : []).find((m) => m.user_id === userId);
    const optimisticAssignee: VideoAssignee = {
      id: `optimistic-${userId}`,
      video_id: videoId,
      user_id: userId,
      assigned_at: new Date().toISOString(),
      user: member
        ? {
          id: member.user_id,
          email: member.email || "",
          full_name: member.full_name || undefined,
          avatar_url: member.avatar_url || undefined,
        }
        : undefined,
    };
    setAssignees((prev) => {
      const safe = Array.isArray(prev) ? prev : [];
      if (safe.some((a) => a.user_id === userId)) return safe;
      return [...safe, optimisticAssignee];
    });
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/assignees`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
        credentials: "include",
      });

      // Handle 503 (expected when table is missing) without logging as error
      if (response.status === 503) {
        const data = await response.json().catch(() => ({}));
        const errorMsg = typeof data.error === "string" ? data.error : "";
        toast({
          title: "Feature not available",
          description: errorMsg || "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }

      const data = await response.json().catch(() => ({}));
      const details = typeof data.details === "string" ? data.details : "";
      const errorMsg = typeof data.error === "string" ? data.error : "";
      const isTableMissing =
        data.migrationRequired ||
        /video_assignees.*(does not exist|not found|was not found)|relation.*video_assignees|database migration/i.test(details + " " + errorMsg);
      if (isTableMissing) {
        toast({
          title: "Feature not available",
          description: "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }
      if (response.status === 409) {
        setAssignees(previousAssignees);
        toast({
          title: "Already assigned",
          description: data.error ?? "User is already assigned to this card.",
          variant: "destructive"
        });
        return;
      }
      if (response.ok) {
        const inserted = data?.assignee as
          | { id: string; video_id?: string; user_id?: string; assigned_at?: string }
          | undefined;
        const userPart =
          (Array.isArray(teamMembers) ? teamMembers : []).find((m) => m.user_id === userId) ?? null;
        const userPayload: VideoAssignee["user"] | undefined = userPart
          ? {
              id: userPart.user_id,
              email: userPart.email || "",
              full_name: userPart.full_name,
              avatar_url: userPart.avatar_url,
            }
          : optimisticAssignee.user;

        let nextList: VideoAssignee[];
        if (inserted?.id) {
          const row: VideoAssignee = {
            id: inserted.id,
            video_id: inserted.video_id ?? videoId,
            user_id: inserted.user_id ?? userId,
            assigned_at: inserted.assigned_at ?? new Date().toISOString(),
            user: userPayload,
          };
          nextList = previousAssignees.some((a) => a.user_id === userId)
            ? previousAssignees.map((a) => (a.user_id === userId ? row : a))
            : [...previousAssignees, row];
        } else {
          nextList = Array.isArray(assignees) ? assignees : previousAssignees;
        }
        setAssignees(nextList);
        const memberName =
          userPayload?.full_name || userPayload?.email || null;
        onAssigneesUpdated?.(nextList, {
          kind: "add",
          userId,
          memberName,
        });
      } else {
        setAssignees(previousAssignees);
        const errorMsg = data.error || "Error";
        const detailsMsg = data.details || data.hint || "Could not add member.";
        const fullMsg = `${errorMsg}: ${detailsMsg}`;

        console.error("Failed to add assignee:", {
          status: response.status,
          statusText: response.statusText,
          error: data.error,
          details: data.details,
          code: data.code,
          hint: data.hint,
          fullData: data
        });

        toast({
          title: errorMsg,
          description: fullMsg.length > 200 ? detailsMsg : fullMsg,
          variant: "destructive"
        });
      }
    } catch (error) {
      setAssignees(previousAssignees);
      toast({
        title: "Error",
        description: "Could not add member. Try again.",
        variant: "destructive"
      });
    }
  };

  const handleRemoveAssignee = async (userId: string) => {
    setMemberActionUserId(userId);
    const previousAssignees = Array.isArray(assignees) ? assignees : [];
    setAssignees((prev) => (Array.isArray(prev) ? prev.filter((a) => a.user_id !== userId) : prev));
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/assignees?userId=${userId}`,
        { method: "DELETE", credentials: "include" }
      );

      if (response.status === 204) {
        const nextList = previousAssignees.filter((a) => a.user_id !== userId);
        const removed = previousAssignees.find((a) => a.user_id === userId);
        onAssigneesUpdated?.(nextList, {
          kind: "remove",
          userId,
          memberName: memberDisplayNameFromAssignee(removed),
        });
        return;
      }

      // Handle 503 (expected when table is missing) without logging as error
      if (response.status === 503) {
        const data = await response.json().catch(() => ({}));
        const errorMsg = typeof data.error === "string" ? data.error : "";
        toast({
          title: "Feature not available",
          description: errorMsg || "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }

      const data = await response.json().catch(() => ({}));
      const details = typeof data.details === "string" ? data.details : "";
      const errorMsg = typeof data.error === "string" ? data.error : "";
      const isTableMissing =
        data.migrationRequired ||
        /video_assignees.*(does not exist|not found|was not found)|relation.*video_assignees|database migration/i.test(details + " " + errorMsg);
      if (isTableMissing) {
        setAssignees(previousAssignees);
        toast({
          title: "Feature not available",
          description: "Assignees feature requires database migration. Run supabase-migrations/apply-assignees.sql in Supabase SQL Editor.",
          variant: "destructive"
        });
        return;
      }
      if (response.ok) {
        const nextList = previousAssignees.filter((a) => a.user_id !== userId);
        const removed = previousAssignees.find((a) => a.user_id === userId);
        onAssigneesUpdated?.(nextList, {
          kind: "remove",
          userId,
          memberName: memberDisplayNameFromAssignee(removed),
        });
      } else {
        setAssignees(previousAssignees);
        const msg = data.details ?? data.error ?? "Could not remove member.";
        toast({
          title: data.error ?? "Error",
          description: typeof msg === "string" ? msg : "Could not remove member.",
          variant: "destructive"
        });
      }
    } catch (error) {
      setAssignees(previousAssignees);
      toast({
        title: "Error",
        description: "Could not remove member. Try again.",
        variant: "destructive"
      });
    } finally {
      setMemberActionUserId(null);
    }
  };

  const handleUpdateDueDate = async (newDate: string) => {
    const newDateTime = newDate ? new Date(newDate).getTime() : null;
    const currentDateTime = dueDate ? new Date(dueDate).getTime() : null;
    if (newDateTime === currentDateTime) return;

    setIsUpdatingDueDate(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ due_date: newDate || null }),
        credentials: "include",
      });

      if (response.ok) {
        onUpdate();
        toast({ title: newDate ? "Due date updated" : "Due date removed" });
      } else {
        toast({ title: "Failed to update due date", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to update due date", variant: "destructive" });
    } finally {
      setIsUpdatingDueDate(false);
    }
  };

  const handleCreateChecklist = async () => {
    if (!checklistTitle.trim()) {
      toast({ title: "Please enter a checklist title", variant: "destructive" });
      return;
    }

    setIsCreatingChecklist(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/checklist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: checklistTitle,
          stage_name: currentStatus || "default",
          is_header: true,
        }),
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json().catch(() => null);
        const createdItem = (() => {
          if (!data || typeof data !== "object") return null;
          const o = data as Record<string, unknown>;
          if (typeof o.error === "string") return null;
          const wrapped = o.item ?? o.checklist_item;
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
        setChecklistTitle("Checklist");
        setIsChecklistPopoverOpen(false);
        if (onChecklistCreated && createdItem) {
          onChecklistCreated(createdItem);
        } else {
          onUpdate();
        }
        toast({ title: "Checklist created" });
      } else {
        toast({ title: "Failed to create checklist", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to create checklist", variant: "destructive" });
    } finally {
      setIsCreatingChecklist(false);
    }
  };

  return (
    <>
      { }
      <div className="flex items-center gap-2 flex-wrap mb-4">
        { }
        <Popover open={isLabelsPopoverOpen} onOpenChange={setIsLabelsPopoverOpen}>
          <PopoverTrigger asChild>
            <Button
              ref={labelsTriggerRef}
              variant="outline"
              size="sm"
              className="h-8 border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-300"
            >
              <Tag className="h-3.5 w-3.5 mr-1.5" />
              Labels
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0 rounded-xl border border-[#E4E7EB] shadow-lg bg-white" align="start" container={labelsPortalContainer} onWheel={(e) => e.stopPropagation()}>
            <div
              className="p-2 space-y-0.5"
              style={{ maxHeight: 256, overflowY: "auto" }}
              role="listbox"
              aria-label="Labels for this card"
              aria-multiselectable="true"
            >
              {labels ? (
                labels.map((label) => {
                const isAssigned = (Array.isArray(assignedLabels) ? assignedLabels : []).some(
                  (al) => assignedProjectLabelId(al) === label.id
                );
                const isPending = pendingLabelId === label.id;
                const isEditingName = nameEditOpenFor === label.id;
                const rowBusy =
                  isPending ||
                  deletingLabelId === label.id ||
                  (updatingLabelId === label.id && !isEditingName);
                return (
                  <div
                    key={label.id}
                    role="option"
                    aria-selected={isAssigned}
                    title={isAssigned ? "Applied to this card — click row to remove" : undefined}
                    className={`group/label flex items-center gap-0.5 rounded-lg transition-colors overflow-hidden ${
                      isAssigned
                        ? "bg-blue-50 ring-1 ring-inset ring-blue-400/70 border-l-[3px] border-l-blue-500 pl-[5px] shadow-sm hover:bg-rose-50/90 hover:ring-rose-300/60"
                        : "border-l-[3px] border-l-transparent pl-[5px]"
                    }`}
                  >
                    {isEditingName ? (
                      <div
                        ref={nameEditContainerRef}
                        className="flex flex-1 min-w-0 items-center gap-1 px-2 py-2"
                        onPointerDownCapture={(e) => {
                          const t = e.target as HTMLElement | null;
                          if (t?.closest?.('button[title="Save"]')) {
                            nameEditCommitIntentRef.current = true;
                          }
                        }}
                      >
                        <div
                          className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/10"
                          style={{ backgroundColor: label.color }}
                          title="Label color"
                          aria-hidden
                        />
                        <input
                          ref={nameEditInputRef}
                          type="text"
                          value={nameEditDraft}
                          onChange={(e) => setNameEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleSaveLabelName(label.id);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              const L = labels?.find((l) => l.id === label.id);
                              setNameEditDraft(L?.name ?? "");
                              setNameEditOpenFor(null);
                            }
                          }}
                          onBlur={(e) => {
                            if (nameEditOpenFor !== label.id) return;
                            if (updatingLabelId === label.id) return;
                            if (nameEditCommitIntentRef.current) return;
                            const next = e.relatedTarget as Node | null;
                            if (next && nameEditContainerRef.current?.contains(next)) return;
                            const L = labels?.find((l) => l.id === label.id);
                            setNameEditDraft(L?.name ?? "");
                            setNameEditOpenFor(null);
                          }}
                          disabled={updatingLabelId === label.id}
                          className="box-border h-5 min-h-0 leading-5 text-[13px] font-medium text-gray-900 bg-white border border-gray-900 rounded px-1.5 py-0 outline-none min-w-0 flex-1 shadow-sm disabled:opacity-60"
                          aria-label="Label name"
                        />
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            if (updatingLabelId !== label.id) void handleSaveLabelName(label.id);
                          }}
                          disabled={updatingLabelId === label.id}
                          aria-busy={updatingLabelId === label.id}
                          className="h-5 w-5 shrink-0 p-0 bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors disabled:opacity-80 disabled:pointer-events-none flex items-center justify-center"
                          title="Save"
                        >
                          {updatingLabelId === label.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                          ) : (
                            <Check className="h-3 w-3" aria-hidden />
                          )}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={`group/labelrow flex flex-1 min-w-0 items-center gap-2.5 px-2 py-2 text-left transition-colors min-h-8 ${isAssigned ? "rounded-none hover:bg-transparent" : "rounded-lg hover:bg-gray-50"}`}
                        style={{ pointerEvents: rowBusy ? "none" : undefined, opacity: rowBusy ? 0.6 : 1 }}
                        onClick={() =>
                          !rowBusy && (isAssigned ? handleRemoveLabel(label.id) : handleAddLabel(label.id))
                        }
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: label.color }}
                        />
                        <span
                          className={`text-[13px] font-medium flex-1 truncate ${isAssigned ? "text-blue-950" : "text-gray-700"}`}
                        >
                          {label.name}
                        </span>
                        {isPending && <Loader2 className="h-3 w-3 animate-spin text-gray-400 shrink-0" />}
                        {isAssigned && !isPending && (
                          <>
                            <Check className="h-3.5 w-3.5 text-blue-500 shrink-0 group-hover/labelrow:hidden" />
                            <X className="h-3.5 w-3.5 text-red-400 shrink-0 hidden group-hover/labelrow:block" />
                          </>
                        )}
                      </button>
                    )}
                    {!isEditingName && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-gray-400 hover:text-gray-700 rounded-lg"
                        disabled={rowBusy}
                        aria-label={`Rename ${label.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setNameEditOpenFor(label.id);
                          setNameEditDraft(label.name);
                          setColorEditOpenFor((prev) => (prev === label.id ? null : prev));
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Popover
                      open={colorEditOpenFor === label.id}
                      onOpenChange={(open) => {
                        if (open) {
                          setColorEditOpenFor(label.id);
                          setColorEditDraft(normalizeLabelHex(label.color));
                          setNameEditOpenFor((prev) => (prev === label.id ? null : prev));
                        } else {
                          setColorEditOpenFor((prev) => (prev === label.id ? null : prev));
                        }
                      }}
                    >
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0 text-gray-400 hover:text-gray-700 rounded-lg"
                          disabled={isPending || updatingLabelId === label.id || deletingLabelId === label.id}
                          aria-label={`Change color for ${label.name}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Palette className="h-3.5 w-3.5" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        className="w-auto p-3 rounded-xl border border-[#E4E7EB] shadow-lg z-230"
                        align="end"
                        side="left"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-gray-600">Label color</p>
                          <div className="flex flex-wrap gap-1">
                            {LABEL_COLOR_PRESETS.map((c) => (
                              <button
                                key={c}
                                type="button"
                                className={`h-6 w-6 rounded-full border-2 shrink-0 ${normalizeLabelHex(colorEditDraft) === c ? "border-gray-900" : "border-transparent"}`}
                                style={{ backgroundColor: c }}
                                onClick={() => setColorEditDraft(c)}
                                aria-label={`Preset ${c}`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center gap-2">
                            <div className={LABEL_COLOR_INPUT_FRAME}>
                              <input
                                type="color"
                                value={normalizeLabelHex(colorEditDraft)}
                                onChange={(e) => setColorEditDraft(e.target.value)}
                                className={LABEL_COLOR_INPUT_CLASS}
                                aria-label="Pick label color"
                              />
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            className="w-full h-8 bg-gray-900 hover:bg-gray-800 text-white"
                            disabled={updatingLabelId === label.id}
                            onClick={() => handleSaveLabelColor(label.id)}
                          >
                            {updatingLabelId === label.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              "Save"
                            )}
                          </Button>
                        </div>
                      </PopoverContent>
                    </Popover>
                    {!isEditingName && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0 text-gray-400 hover:text-red-600 rounded-lg"
                        disabled={rowBusy}
                        aria-label={`Delete ${label.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setLabelPendingDelete({ id: label.id, name: label.name });
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                );
                })
              ) : (
                <div className="py-6 flex items-center justify-center">
                  <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                </div>
              )}
            </div>
            <div className="p-2 border-t border-[#E4E7EB] space-y-2">
              <div className="flex flex-wrap gap-1 px-0.5">
                {LABEL_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`h-5 w-5 rounded-full border-2 shrink-0 ${normalizeLabelHex(newLabelColor) === c ? "border-gray-900" : "border-transparent"}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setNewLabelColor(c)}
                    aria-label={`New label color ${c}`}
                  />
                ))}
              </div>
              <div className="flex gap-1.5 items-center">
                <div className={LABEL_COLOR_INPUT_FRAME}>
                  <input
                    type="color"
                    value={normalizeLabelHex(newLabelColor)}
                    onChange={(e) => setNewLabelColor(e.target.value)}
                    className={LABEL_COLOR_INPUT_CLASS}
                    aria-label="New label color"
                    disabled={isCreatingLabel}
                  />
                </div>
                <Input
                  placeholder="New label…"
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCreateLabel();
                    }
                  }}
                  className="h-8 text-[13px] rounded-lg border-[#E4E7EB] bg-white focus-visible:ring-gray-300 focus-visible:border-gray-400 placeholder:text-gray-400 flex-1 min-w-0"
                  disabled={isCreatingLabel}
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={isCreatingLabel}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleCreateLabel();
                  }}
                  className="h-8 px-3 bg-gray-900 hover:bg-gray-800 text-white border-0 rounded-lg text-[13px] font-medium shrink-0"
                >
                  {isCreatingLabel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {can("board_set_deadlines") && (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-300"
              >
                <Calendar className="h-3.5 w-3.5 mr-1.5" />
                Dates
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-auto p-0 rounded-xl border border-[#E4E7EB] shadow-lg overflow-hidden bg-white overscroll-contain"
              align="start"
              onWheel={(e) => e.stopPropagation()}
            >
              <div className="relative">
                {isUpdatingDueDate && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/80 backdrop-blur-[2px]">
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-8 w-8 animate-spin text-gray-600" />
                      <span className="text-xs font-medium text-gray-700">Updating…</span>
                    </div>
                  </div>
                )}
                <div className={`sm:flex ${isUpdatingDueDate ? "pointer-events-none select-none" : ""}`}>
                  <div className="bg-white shrink-0">
                    <div className="px-3 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                      Day
                    </div>
                    <div className="px-2 pb-2">
                      <CalendarComponent
                        mode="single"
                        selected={dueDate ? new Date(dueDate) : undefined}
                        onSelect={(date) => {
                          if (date) {
                            const existingDate = dueDate ? new Date(dueDate) : new Date();
                            date.setHours(existingDate.getHours());
                            date.setMinutes(existingDate.getMinutes());
                            handleUpdateDueDate(date.toISOString());
                          }
                        }}
                        disabled={(date) => date < new Date("1900-01-01")}
                        showOutsideDays={false}
                        weekStartsOn={0}
                        initialFocus
                        className="rounded-lg border-0"
                        formatters={{
                          formatWeekdayName: (date) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getDay()],
                        }}
                        classNames={{
                          caption_label: "text-sm font-semibold text-gray-800",
                          button_previous: "text-gray-600 hover:bg-gray-100 hover:text-gray-800",
                          button_next: "text-gray-600 hover:bg-gray-100 hover:text-gray-800",
                          weekday: "text-gray-500 font-medium text-[0.7rem] w-8 min-w-[2rem]",
                          day: "h-8 w-8 min-w-[2rem] rounded-lg hover:bg-gray-100 focus:bg-gray-100 rounded-lg",
                          selected:
                            "[&>button]:!bg-gray-900 [&>button]:!text-white [&>button]:hover:!bg-gray-800 [&>button]:hover:!text-white [&>button]:font-semibold [&>button]:rounded-lg [&>button]:shadow-sm [&>button]:ring-2 [&>button]:ring-gray-300",
                          today: "[&>button]:ring-2 [&>button]:ring-gray-300 [&>button]:rounded-lg [&>button]:font-semibold [&>button]:bg-transparent [&>button]:text-gray-900",
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col min-w-[140px] bg-white border-l border-[#E4E7EB]">
                    <div className="px-3 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                      Time
                    </div>
                    <div className="flex flex-row gap-1 px-1 pb-2 min-h-0">
                      <div
                        className="time-picker-scrollbar h-[260px] min-h-0 min-w-[56px] shrink-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y py-1 rounded-lg"
                        style={{ scrollbarGutter: "stable" }}
                        onWheel={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-col gap-0.5 items-center">
                          {Array.from({ length: 24 }, (_, i) => i)
                            .reverse()
                            .map((hour) => {
                              const currentHour = dueDate ? new Date(dueDate).getHours() : -1;
                              const isSelected = currentHour === hour;
                              return (
                                <Button
                                  key={hour}
                                  size="sm"
                                  variant="ghost"
                                  className={`w-12 h-8 text-sm font-mono transition-all ${isSelected ? "bg-gray-900 text-white shadow-sm hover:bg-gray-900 hover:text-white rounded-lg font-semibold" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 rounded-lg"}`}
                                  onClick={() => {
                                    const date = dueDate ? new Date(dueDate) : new Date();
                                    date.setHours(hour);
                                    handleUpdateDueDate(date.toISOString());
                                  }}
                                >
                                  {hour.toString().padStart(2, "0")}
                                </Button>
                              );
                            })}
                        </div>
                      </div>
                      <div
                        className="time-picker-scrollbar h-[260px] min-h-0 min-w-[56px] shrink-0 overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y py-1 rounded-lg"
                        style={{ scrollbarGutter: "stable" }}
                        onWheel={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-col gap-0.5 items-center">
                          {Array.from({ length: 12 }, (_, i) => i * 5).map((minute) => {
                            const currentMinute = dueDate ? new Date(dueDate).getMinutes() : -1;
                            const isSelected = currentMinute === minute;
                            return (
                              <Button
                                key={minute}
                                size="sm"
                                variant="ghost"
                                className={`w-12 h-8 text-sm font-mono transition-all ${isSelected ? "bg-gray-900 text-white shadow-sm hover:bg-gray-900 hover:text-white rounded-lg font-semibold" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 rounded-lg"}`}
                                onClick={() => {
                                  const date = dueDate ? new Date(dueDate) : new Date();
                                  date.setMinutes(minute);
                                  handleUpdateDueDate(date.toISOString());
                                }}
                              >
                                {minute.toString().padStart(2, "0")}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className={`flex gap-2 px-3 py-2.5 ${isUpdatingDueDate ? "pointer-events-none" : ""}`}>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="flex-1 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    onClick={() => handleUpdateDueDate("")}
                  >
                    Clear
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1 bg-gray-900 hover:bg-gray-800 text-white border-0 shadow-sm rounded-lg transition-all font-medium"
                    onClick={() => handleUpdateDueDate(new Date().toISOString())}
                  >
                    Now
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        )}

        { }
        <Popover open={isChecklistPopoverOpen} onOpenChange={setIsChecklistPopoverOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-300 rounded-lg">
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              Checklist
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-4 rounded-xl border border-[#E4E7EB] shadow-lg bg-white">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Add checklist</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 hover:bg-muted"
                  onClick={() => setIsChecklistPopoverOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="checklist-title" className="text-xs font-semibold text-foreground">
                  Title
                </Label>
                <Input
                  id="checklist-title"
                  placeholder="Checklist"
                  value={checklistTitle}
                  onChange={(e) => setChecklistTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleCreateChecklist();
                    }
                  }}
                  className="h-9 bg-background"
                />
              </div>

              <Button
                size="sm"
                onClick={handleCreateChecklist}
                disabled={isCreatingChecklist}
                className="w-full h-9 bg-gray-900 hover:bg-gray-800 text-white border-0 shadow-sm rounded-lg font-medium disabled:opacity-90"
              >
                {isCreatingChecklist ? (
                  <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                ) : (
                  "Add"
                )}
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        {can("board_assign_members") && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 border-[#E4E7EB] bg-white text-gray-700 hover:bg-gray-50 hover:border-gray-300 rounded-lg">
                <User className="h-3.5 w-3.5 mr-1.5" />
                Members
              </Button>
            </PopoverTrigger>
            <PopoverContent className="flex w-64 max-h-[min(24rem,calc(100vh-2rem))] flex-col gap-3 overflow-hidden p-3 rounded-xl border border-[#E4E7EB] shadow-lg bg-white">
              <h3 className="shrink-0 text-sm font-semibold text-gray-800 flex items-center gap-2">
                <span className="size-2 rounded-full bg-gray-400" />
                Members
              </h3>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
                <div className="space-y-1">
                  {(Array.isArray(teamMembers) ? teamMembers : []).map((member) => {
                    const isAssigned = (Array.isArray(assignees) ? assignees : []).some((a) => a.user_id === member.user_id);
                    const isLoading = memberActionUserId === member.user_id;
                    const memberLabel = member.full_name || member.email || "Unknown";
                    const avatarSrc =
                      typeof member.avatar_url === "string" && member.avatar_url.trim()
                        ? member.avatar_url.trim()
                        : undefined;
                    return (
                      <div
                        key={member.id ?? member.user_id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl hover:bg-gray-50 transition-colors border border-transparent hover:border-gray-200"
                        style={{ cursor: isLoading ? "wait" : "pointer" }}
                        onClick={() => {
                          if (isLoading) return;
                          isAssigned
                            ? handleRemoveAssignee(member.user_id)
                            : handleAddAssignee(member.user_id);
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Avatar className="h-7 w-7 shrink-0 border border-border">
                            {avatarSrc ? (
                              <RadixAvatarImage src={avatarSrc} alt={memberLabel} />
                            ) : null}
                            <AvatarFallback className="text-[10px] font-medium bg-gray-100 text-gray-600">
                              {getAvatarInitials(memberLabel)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm font-medium text-foreground truncate">
                            {memberLabel}
                          </span>
                        </div>
                        {isLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin text-gray-400 shrink-0" />
                        ) : isAssigned ? (
                          <div className="h-4 w-4 rounded-sm bg-primary flex items-center justify-center">
                            <X className="h-3 w-3 text-primary-foreground" />
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {can("board_assign_members") && Array.isArray(assignees) && assignees.length > 0 && (
        <div className="mb-4">
          <h4 className="text-sm font-semibold mb-2">Members</h4>
          <TooltipProvider delayDuration={200}>
            <div className="flex items-center -space-x-1.5">
              {assignees.map((assignee) => {
                const teamMember = (Array.isArray(teamMembers) ? teamMembers : []).find(m => m.user_id === assignee.user_id);
                const displayName = teamMember?.full_name || teamMember?.email || "Unknown";
                const isRemoving = memberActionUserId === assignee.user_id;

                return (
                  <Tooltip key={assignee.id}>
                    <TooltipTrigger asChild>
                      <div className="relative group">
                        <div className="ring-2 ring-white rounded-full">
                          <UserAvatarImage
                            src={teamMember?.avatar_url}
                            alt={displayName}
                            fallbackText={displayName}
                            size="xs"
                          />
                        </div>
                        <button
                          onClick={() => !isRemoving && handleRemoveAssignee(assignee.user_id)}
                          disabled={isRemoving}
                          className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-gray-900 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-100 disabled:cursor-wait"
                        >
                          {isRemoving ? (
                            <Loader2 className="h-2 w-2 animate-spin" />
                          ) : (
                            <X className="h-2 w-2" />
                          )}
                        </button>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="text-xs">
                      {displayName}
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </TooltipProvider>
        </div>
      )}

      { }
      {Array.isArray(assignedLabels) && assignedLabels.length > 0 && (
        <div className="mb-4">
          <h4 className="text-sm font-semibold mb-2">Labels</h4>
          <div className="flex flex-wrap gap-1.5">
            {assignedLabels.map((al) => {
              const color = al.label?.color || al.color || "#3b82f6";
              const name = al.label?.name || al.name || "Label";
              const labelId = al.label_id || al.label?.id || al.id;
              return (
                <div
                  key={al.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium group/pill cursor-default"
                  style={{
                    backgroundColor: color + "1a",
                    color: color,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  {name}
                  <button
                    onClick={() => handleRemoveLabel(labelId)}
                    className="opacity-0 group-hover/pill:opacity-100 transition-opacity -mr-0.5"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <AlertDialog
        open={labelPendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deletingLabelId) setLabelPendingDelete(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-[400px] border-[#E4E7EB] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-semibold text-gray-900">Delete label</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-gray-500">
              {labelPendingDelete
                ? `“${labelPendingDelete.name}” will be removed from the project. It will be unassigned from all cards.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingLabelId !== null}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              className="bg-red-600 hover:bg-red-700 text-white sm:ml-2"
              disabled={deletingLabelId !== null}
              onClick={() => void handleConfirmDeleteProjectLabel()}
            >
              {deletingLabelId ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-2 inline" />
                  Deleting…
                </>
              ) : (
                "Delete label"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
