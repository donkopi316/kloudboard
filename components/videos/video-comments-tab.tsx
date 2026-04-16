"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

import { apiFetch } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AvatarImage } from "@/components/ui/avatar-image";
import { useToast } from "@/hooks/use-toast";
import { VideoComment, VideoActivityLog } from "@/lib/types/video.types";
import { cn } from "@/lib/utils";

interface TeamMember {
  user_id: string;
  email?: string;
  full_name?: string | null;
  avatar_url?: string | null;
  user?: {
    id?: string;
    email?: string;
    full_name?: string;
    avatar_url?: string;
  };
}

interface VideoCommentsTabProps {
  projectId: string;
  videoId: string;
  onChange?: () => void;
  mode?: "activity" | "comments";
  /** When this value changes, activity list is refetched (e.g. after move, add attachment, etc.) */
  activityRefreshKey?: number;
  teamMembers?: TeamMember[];
  /** Optional pre-fetched data from the details endpoint. */
  initialComments?: VideoComment[];
  initialActivity?: VideoActivityLog[];
  /** Logged-in user (for optimistic activity rows: avatar may only exist here or on team roster). */
  viewerProfile?: {
    userId: string;
    avatar_url?: string;
    full_name?: string;
    email?: string;
  } | null;
  /** When `key` changes, prepend `entry` or `entries` (e.g. checklist add before GET /activity completes). */
  optimisticActivityAppend?:
    | { key: number; entry: VideoActivityLog }
    | { key: number; entries: VideoActivityLog[] }
    | null;
}

type ActivityItem =
  | { type: "comment"; data: VideoComment; date: Date }
  | { type: "log"; data: VideoActivityLog; date: Date };

const OPT_ACT_PREFIX = "opt-act-";
/** @deprecated checklist-only prefix; still recognized for merge */
const OPT_CLI_PREFIX = "opt-cli-";

type VideoCommentWithReplies = VideoComment & { replies: VideoComment[] };

function nestVideoComments(flat: VideoComment[]): VideoCommentWithReplies[] {
  const nodes = flat.map((c) => ({ ...c, replies: [] as VideoComment[] }));
  const byId = new Map<string, VideoCommentWithReplies>();
  for (const c of nodes) {
    byId.set(c.id, c as VideoCommentWithReplies);
  }
  const roots: VideoCommentWithReplies[] = [];
  for (const c of nodes) {
    const pid = c.parent_id;
    if (!pid) {
      roots.push(c as VideoCommentWithReplies);
    } else {
      const parent = byId.get(pid);
      if (parent) {
        parent.replies.push(c);
      } else {
        roots.push(c as VideoCommentWithReplies);
      }
    }
  }
  roots.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  for (const r of roots) {
    r.replies.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }
  return roots;
}

function isOptimisticActivityId(id: string | undefined): boolean {
  return typeof id === "string" && (id.startsWith(OPT_ACT_PREFIX) || id.startsWith(OPT_CLI_PREFIX));
}

const OPTIMISTIC_SUPERSEDE_WINDOW_MS = 120_000;

function serverHasMatchingActivity(server: VideoActivityLog[], opt: VideoActivityLog): boolean {
  const uid = opt.user_id;
  const t = new Date(opt.created_at).getTime();
  const withinWindow = (s: VideoActivityLog) =>
    Math.abs(new Date(s.created_at).getTime() - t) < OPTIMISTIC_SUPERSEDE_WINDOW_MS;

  switch (opt.action_type) {
    case "add_checklist_item": {
      const title = opt.details?.title;
      return server.some(
        (s) =>
          s.action_type === "add_checklist_item" &&
          s.user_id === uid &&
          s.details?.title === title &&
          withinWindow(s),
      );
    }
    case "delete_checklist_item": {
      const title = opt.details?.title;
      return server.some(
        (s) =>
          s.action_type === "delete_checklist_item" &&
          s.user_id === uid &&
          s.details?.title === title &&
          withinWindow(s),
      );
    }
    case "add_member": {
      const assignedId = opt.details?.user_id;
      return server.some(
        (s) =>
          s.action_type === "add_member" &&
          s.user_id === uid &&
          s.details?.user_id === assignedId &&
          withinWindow(s),
      );
    }
    case "remove_member": {
      const removedId = opt.details?.user_id;
      return server.some(
        (s) =>
          s.action_type === "remove_member" &&
          s.user_id === uid &&
          s.details?.user_id === removedId &&
          withinWindow(s),
      );
    }
    case "add_attachment": {
      const name = opt.details?.name;
      return server.some(
        (s) =>
          s.action_type === "add_attachment" &&
          s.user_id === uid &&
          s.details?.name === name &&
          withinWindow(s),
      );
    }
    case "add_label": {
      const labelName = opt.details?.label_name;
      const labelId = opt.details?.label_id;
      return server.some((s) => {
        if (s.action_type !== "add_label" || s.user_id !== uid || !withinWindow(s)) return false;
        if (labelId && s.details?.label_id === labelId) return true;
        return s.details?.label_name === labelName;
      });
    }
    case "remove_label": {
      const labelName = opt.details?.label_name;
      const labelId = opt.details?.label_id;
      return server.some((s) => {
        if (s.action_type !== "remove_label" || s.user_id !== uid || !withinWindow(s)) return false;
        if (labelId && s.details?.label_id === labelId) return true;
        return s.details?.label_name === labelName;
      });
    }
    default:
      return server.some(
        (s) => s.action_type === opt.action_type && s.user_id === uid && withinWindow(s),
      );
  }
}

/** After GET /activity, drop client-only rows once the server returns a matching entry. */
function mergeServerActivityWithOptimistic(
  server: VideoActivityLog[],
  prev: VideoActivityLog[],
): VideoActivityLog[] {
  const optimistic = prev.filter((l) => isOptimisticActivityId(l.id));
  const kept = optimistic.filter((o) => !serverHasMatchingActivity(server, o));
  const byId = new Map<string, VideoActivityLog>();
  for (const s of server) {
    byId.set(s.id, s);
  }
  for (const k of kept) {
    if (!byId.has(k.id)) {
      byId.set(k.id, k);
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export function VideoCommentsTab({
  projectId,
  videoId,
  onChange,
  mode = "activity",
  activityRefreshKey,
  teamMembers = [],
  initialComments,
  initialActivity,
  viewerProfile,
  optimisticActivityAppend,
}: VideoCommentsTabProps) {
  const [comments, setComments] = useState<VideoComment[]>(initialComments ?? []);
  const [logs, setLogs] = useState<VideoActivityLog[]>(initialActivity ?? []);
  const appliedOptimisticKeysRef = useRef<Set<number>>(new Set());
  const [newComment, setNewComment] = useState("");
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [editingComment, setEditingComment] = useState<VideoComment | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  // @mention state
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionStartIndex, setMentionStartIndex] = useState<number | null>(null);
  const [mentionSearch, setMentionSearch] = useState("");
  const [mentionTarget, setMentionTarget] = useState<"main" | "reply">("main");
  const mainTextareaRef = useRef<HTMLTextAreaElement>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement>(null);
  const mentionDropdownRef = useRef<HTMLDivElement>(null);

  /** After first non-empty activity payload or any successful fetch, refetch without skeleton. */
  const activitySilentEligibleRef = useRef(false);
  const logsRef = useRef(logs);
  logsRef.current = logs;

  // @mention helpers
  const handleMentionInput = useCallback(
    (value: string, cursorPos: number, target: "main" | "reply") => {
      const textBeforeCursor = value.substring(0, cursorPos);
      const lastAtIndex = textBeforeCursor.lastIndexOf("@");
      if (lastAtIndex !== -1) {
        const textAfterAt = textBeforeCursor.substring(lastAtIndex + 1);
        const charBeforeAt = lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : " ";
        if (
          (charBeforeAt === " " || charBeforeAt === "\n" || lastAtIndex === 0) &&
          !textAfterAt.includes(" ") &&
          !textAfterAt.includes("\n")
        ) {
          setMentionOpen(true);
          setMentionStartIndex(lastAtIndex);
          setMentionSearch(textAfterAt.toLowerCase());
          setMentionTarget(target);
          return;
        }
      }
      setMentionOpen(false);
      setMentionStartIndex(null);
    },
    [],
  );

  const handleMentionSelect = useCallback(
    (member: TeamMember) => {
      if (mentionStartIndex === null) return;
      const displayName = member.full_name || member.email?.split("@")[0] || "user";
      const isMain = mentionTarget === "main";
      const text = isMain ? newComment : replyText;
      const textareaEl = isMain ? mainTextareaRef.current : replyTextareaRef.current;
      const cursorPos = textareaEl?.selectionStart ?? text.length;
      const beforeMention = text.substring(0, mentionStartIndex);
      const afterMention = text.substring(cursorPos);
      const updated = `${beforeMention}@${displayName} ${afterMention}`;
      if (isMain) setNewComment(updated);
      else setReplyText(updated);
      setMentionOpen(false);
      setMentionStartIndex(null);
      setTimeout(() => {
        if (textareaEl) {
          const newPos = beforeMention.length + displayName.length + 2;
          textareaEl.focus();
          textareaEl.setSelectionRange(newPos, newPos);
        }
      }, 0);
    },
    [mentionStartIndex, mentionTarget, newComment, replyText],
  );

  const filteredMentionMembers = useMemo(() => {
    const uid = viewerProfile?.userId;
    return teamMembers.filter((m) => {
      const memberId = m.user_id || m.user?.id;
      if (memberId && uid && memberId === uid) return false;
      const name = (m.full_name || m.user?.full_name || "").toLowerCase();
      const email = (m.email || m.user?.email || "").toLowerCase();
      return name.includes(mentionSearch) || email.includes(mentionSearch);
    });
  }, [teamMembers, mentionSearch, viewerProfile?.userId]);

  // Keep local tab state in sync when switching cards.
  useEffect(() => {
    setComments(initialComments ?? []);
  }, [videoId, initialComments]);

  useEffect(() => {
    appliedOptimisticKeysRef.current.clear();
    const initial = initialActivity ?? [];
    setLogs(initial);
    activitySilentEligibleRef.current = (initial?.length ?? 0) > 0;
  }, [videoId]);

  useEffect(() => {
    if (!optimisticActivityAppend) return;
    const { key } = optimisticActivityAppend;
    if (appliedOptimisticKeysRef.current.has(key)) return;
    appliedOptimisticKeysRef.current.add(key);
    activitySilentEligibleRef.current = true;
    const entries =
      "entries" in optimisticActivityAppend
        ? optimisticActivityAppend.entries
        : [optimisticActivityAppend.entry];
    if (!entries.length) return;
    setLogs((prev) => [...entries, ...prev]);
  }, [optimisticActivityAppend]);

  const fetchComments = useCallback(async () => {
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/comments`);
      if (response.ok) {
        const data = await response.json();
        const raw = Array.isArray(data?.comments)
          ? data.comments
          : Array.isArray(data)
            ? data
            : [];
        setComments(raw);
      }
    } catch (error) {
      console.error("Error fetching comments:", error);
    }
  }, [projectId, videoId]);

  const fetchLogs = useCallback(async () => {
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/activity?limit=40`,
      );
      if (response.ok) {
        const data = await response.json();
        const server = Array.isArray(data?.activity) ? data.activity : [];
        setLogs((prev) => mergeServerActivityWithOptimistic(server, prev));
        activitySilentEligibleRef.current = true;
      }
    } catch (error) {
      console.error("Error fetching activity logs:", error);
    }
  }, [projectId, videoId]);

  useEffect(() => {
    const refreshRequested = activityRefreshKey !== undefined && activityRefreshKey !== 0;
    const commentsMissing = initialComments === undefined;
    const activityMissing = initialActivity === undefined;

    // Lazy rule: only fetch comments when the Comments tab is active.
    const shouldFetchComments = mode === "comments" && (commentsMissing || refreshRequested);
    // Activity logs can be refreshed whenever `activityRefreshKey` changes.
    const shouldFetchLogs = activityMissing || refreshRequested;
    const deferInitialActivityFetch =
      mode === "activity" &&
      shouldFetchLogs &&
      initialActivity === undefined &&
      !refreshRequested;

    if (!shouldFetchComments && !shouldFetchLogs) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const run = () => {
      if (cancelled) return;
      void (async () => {
        if (mode === "activity") {
          if (shouldFetchLogs && !cancelled) {
            const silent =
              activitySilentEligibleRef.current || logsRef.current.length > 0;
            if (!silent) setLoading(true);
            await fetchLogs();
            if (!cancelled && !silent) setLoading(false);
          }
          return;
        }

        // mode === "comments"
        if (shouldFetchLogs && !cancelled) {
          void fetchLogs();
        }
        if (shouldFetchComments && !cancelled) {
          setLoading(true);
          await fetchComments();
          if (!cancelled) setLoading(false);
        }
      })();
    };

    if (deferInitialActivityFetch) {
      let cancelScheduled: (() => void) | undefined;
      if (typeof requestIdleCallback !== "undefined") {
        const idleCallbackId = requestIdleCallback(() => {
          if (!cancelled) run();
        }, { timeout: 800 });
        cancelScheduled = () => {
          if (typeof cancelIdleCallback !== "undefined") {
            cancelIdleCallback(idleCallbackId);
          }
        };
      } else {
        const timeoutId = window.setTimeout(() => {
          if (!cancelled) run();
        }, 1);
        cancelScheduled = () => clearTimeout(timeoutId);
      }
      return () => {
        cancelled = true;
        cancelScheduled?.();
      };
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [
    projectId,
    videoId,
    mode,
    activityRefreshKey,
    initialComments,
    initialActivity,
    fetchComments,
    fetchLogs,
  ]);

  const handleAddComment = async () => {
    if (!newComment.trim()) return;

    setSubmitting(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment }),
      });

      if (response.ok) {
        setNewComment("");
        await fetchComments();
        toast({ title: "Comment added" });
        if (onChange) onChange();
      } else {
        const err = await response.json().catch(() => ({}));
        toast({
          title: "Failed to add comment",
          description: typeof (err as { error?: string }).error === "string" ? (err as { error: string }).error : undefined,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({ title: "Failed to add comment", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditComment = async () => {
    if (!editingComment || !newComment.trim()) return;

    setSubmitting(true);
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/comments/${editingComment.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: newComment }),
        }
      );

      if (response.ok) {
        const data = await response.json().catch(() => ({}));
        const updatedContent = newComment.trim();
        setNewComment("");
        setEditingComment(null);
        if (data?.id) {
          setComments((prev) =>
            prev.map((c) =>
              c.id === editingComment.id
                ? {
                  ...c,
                  content: data.content ?? updatedContent,
                  is_edited: data.is_edited ?? true,
                  edited_at: data.edited_at ?? c.edited_at,
                  updated_at: data.updated_at ?? c.updated_at,
                }
                : c
            )
          );
        } else {
          fetchComments();
        }
        toast({ title: "Comment updated" });
        if (onChange) onChange();
      } else {
        const err = await response.json().catch(() => ({}));
        toast({
          title: "Failed to update comment",
          description: typeof (err as { error?: string }).error === "string" ? (err as { error: string }).error : undefined,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({ title: "Failed to update comment", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const response = await apiFetch(
        `/api/projects/${projectId}/videos/${videoId}/comments/${commentId}`,
        { method: "DELETE" }
      );

      if (response.ok) {
        setComments((prev) =>
          prev.filter((c) => c.id !== commentId && c.parent_id !== commentId),
        );
        if (replyingToId === commentId) {
          setReplyingToId(null);
          setReplyText("");
        }
        toast({ title: "Comment deleted" });
        if (onChange) onChange();
      } else {
        toast({ title: "Failed to delete comment", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to delete comment", variant: "destructive" });
    }
  };

  const handlePostReply = async (parentId: string) => {
    const text = replyText.trim();
    if (!text) return;
    setSubmittingReply(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/videos/${videoId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text, parent_id: parentId }),
      });
      if (response.ok) {
        setReplyText("");
        setReplyingToId(null);
        await fetchComments();
        toast({ title: "Reply posted" });
        if (onChange) onChange();
      } else {
        const err = await response.json().catch(() => ({}));
        toast({
          title: "Failed to post reply",
          description: typeof (err as { error?: string }).error === "string" ? (err as { error: string }).error : undefined,
          variant: "destructive",
        });
      }
    } catch {
      toast({ title: "Failed to post reply", variant: "destructive" });
    } finally {
      setSubmittingReply(false);
    }
  };

  const startEdit = (comment: VideoComment) => {
    setReplyingToId(null);
    setReplyText("");
    setEditingComment(comment);
    setNewComment(comment.content);
  };

  const cancelEdit = () => {
    setEditingComment(null);
    setNewComment("");
  };

  // Resolve user info: server rows use joined `log.user`; optimistic rows often lack avatar on `log.user`
  // (auth session uses picture/metadata keys). Prefer team roster + viewer profile for those.
  const resolveUser = (
    userId: string,
    logUser?: { id?: string; email?: string; full_name?: string; avatar_url?: string } | null,
    logId?: string,
  ) => {
    const member = teamMembers.find((m) => m.user_id === userId);
    const memberAvatar = member?.avatar_url || member?.user?.avatar_url;
    const memberName = member?.full_name || member?.user?.full_name;
    const memberEmail = member?.email || member?.user?.email;
    const logAvatar =
      logUser?.avatar_url && String(logUser.avatar_url).trim()
        ? String(logUser.avatar_url).trim()
        : undefined;
    const viewer =
      viewerProfile?.userId && viewerProfile.userId === userId ? viewerProfile : null;
    const viewerAvatar =
      viewer?.avatar_url && String(viewer.avatar_url).trim()
        ? String(viewer.avatar_url).trim()
        : undefined;
    const optimistic = isOptimisticActivityId(logId);
    const avatar_url = optimistic
      ? memberAvatar ||
        viewerAvatar ||
        logAvatar ||
        undefined
      : logAvatar || memberAvatar || viewerAvatar || undefined;
    return {
      id: userId,
      email: logUser?.email || viewer?.email || memberEmail || undefined,
      full_name: logUser?.full_name || viewer?.full_name || memberName || undefined,
      avatar_url,
    };
  };

  const renderLogMessage = (log: VideoActivityLog) => {
    const { action_type, details } = log;
    const d = details || {};
    switch (action_type) {
      case "update_status":
        return (
          <span>
            moved this card from <span className="font-medium">{d.from}</span> to <span className="font-medium">{d.to}</span>
          </span>
        );
      case "add_attachment":
        return (
          <span>
            attached <span className="font-medium text-gray-800">{d.name || "a file"}</span> to this card
          </span>
        );
      case "add_member":
        return (
          <span>
            added {d.member_name ? <span className="font-medium">{d.member_name}</span> : "a member"} to this card
          </span>
        );
      case "remove_member":
        return (
          <span>
            removed {d.member_name ? <span className="font-medium">{d.member_name}</span> : "a member"} from this card
          </span>
        );
      case "add_label":
        return (
          <span>
            added {d.label_name ? <><span className="font-medium">{d.label_name}</span> label</> : "a label"} to this card
          </span>
        );
      case "remove_label":
        return (
          <span>
            removed {d.label_name ? <><span className="font-medium">{d.label_name}</span> label</> : "a label"} from this card
          </span>
        );
      case "add_checklist_item":
        return (
          <span>
            added <span className="italic">{d.title}</span> to checklist
          </span>
        );
      case "complete_checklist_item":
        return (
          <span>
            completed <span className="italic">{d.title}</span>
          </span>
        );
      case "incomplete_checklist_item":
        return (
          <span>
            marked <span className="italic">{d.title}</span> incomplete
          </span>
        );
      case "delete_checklist_item":
        return (
          <span>
            deleted <span className="italic">{d.title}</span> from checklist
          </span>
        );
      case "update_description":
        return <span>updated the description</span>;
      case "update_due_date":
        return <span>changed the due date</span>;
      case "archive":
        return <span>archived this card</span>;
      case "unarchive":
        return <span>sent this card to the board</span>;
      case "assign_checklist_item":
        return (
          <span>
            assigned <span className="italic">{d.title}</span> to {d.assigned_to ? "someone" : "unassigned"}
          </span>
        );
      case "add_comment":
        return <span>added a comment</span>;
      default:
        return <span>performed an action</span>;
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    // Trello-style full date for older items (e.g. "Jan 30, 2026, 1:07 AM")
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const sortedActivityLogs = useMemo(
    () =>
      (Array.isArray(logs) ? [...logs] : []).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      ),
    [logs],
  );

  const threadedComments = useMemo(() => nestVideoComments(comments), [comments]);

  const activityScrollParentRef = useRef<HTMLDivElement>(null);
  const activityVirtualCount =
    mode === "activity" && !loading && sortedActivityLogs.length > 0 ? sortedActivityLogs.length : 0;
  const rowVirtualizer = useVirtualizer({
    count: activityVirtualCount,
    getScrollElement: () => activityScrollParentRef.current,
    estimateSize: () => 72,
    overscan: 8,
  });

  // Activity mode - show all activity logs (fill modal column; scroll inside, no fixed cap)
  if (mode === "activity") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div ref={activityScrollParentRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
        {loading ? (
          <div className="space-y-3">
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
        ) : sortedActivityLogs.length === 0 ? (
          <p className="text-[12px] text-gray-400 text-center py-8">No activity yet</p>
        ) : (
          <div
            className="relative w-full"
            style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
          >
            {rowVirtualizer.getVirtualItems().map((vi) => {
              const log = sortedActivityLogs[vi.index];
              const user = resolveUser(log.user_id, log.user, log.id);
              const userName = user.full_name || user.email || "Unknown";
              return (
                <div
                  key={log.id}
                  className="absolute left-0 top-0 flex w-full gap-2.5 pb-3"
                  style={{ transform: `translateY(${vi.start}px)` }}
                  data-index={vi.index}
                  ref={rowVirtualizer.measureElement}
                >
                  <div className="mt-0.5 shrink-0">
                    <AvatarImage
                      src={user.avatar_url}
                      alt={userName}
                      fallbackText={userName}
                      size="xs"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] leading-relaxed text-gray-600">
                      <span className="font-medium text-gray-800">{userName}</span>
                      <span className="ml-1 text-gray-500">{renderLogMessage(log)}</span>
                    </div>
                    <span className="text-[10px] text-gray-400">{formatDate(log.created_at)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      </div>
    );
  }

  // Comments tab — thread + composer
  const viewerDisplayName =
    viewerProfile?.full_name ||
    viewerProfile?.email?.split("@")[0] ||
    "You";

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* Comment input at top */}
      <div className="space-y-2 mb-4">
        {editingComment && (
          <div className="flex items-center justify-between px-2.5 py-2 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-[11px] text-amber-700">Editing comment</p>
            <button
              className="text-[11px] text-amber-600 hover:text-amber-800 font-medium"
              onClick={cancelEdit}
            >
              Cancel
            </button>
          </div>
        )}
        <div className="flex gap-2.5">
          <div className="shrink-0">
            <AvatarImage
              src={viewerProfile?.avatar_url}
              alt={viewerDisplayName}
              fallbackText={viewerDisplayName}
              size="xs"
              className="h-7 w-7 text-[10px]"
            />
          </div>
          <div className="relative flex-1 space-y-2">
            <Textarea
              ref={mainTextareaRef}
              placeholder="Write a comment... Use @ to mention"
              value={newComment}
              onChange={(e) => {
                setNewComment(e.target.value);
                handleMentionInput(e.target.value, e.target.selectionStart || 0, "main");
              }}
              onKeyDown={(e) => {
                if (mentionOpen && e.key === "Escape") {
                  e.preventDefault();
                  setMentionOpen(false);
                }
              }}
              rows={2}
              className="min-h-[52px] resize-none text-[12px] bg-white border border-gray-200 rounded-lg focus:border-gray-300 focus:ring-1 focus:ring-gray-300 py-2 px-3 placeholder:text-gray-400 transition-colors"
            />
            {mentionOpen && mentionTarget === "main" && filteredMentionMembers.length > 0 && (
              <div
                ref={mentionDropdownRef}
                className="absolute left-0 right-0 top-full mt-1 z-50 max-h-[160px] overflow-y-auto rounded-lg border border-[#E4E7EB] bg-white shadow-lg"
              >
                {filteredMentionMembers.slice(0, 6).map((member) => {
                  const name = member.full_name || member.user?.full_name || member.email || "Unknown";
                  return (
                    <button
                      key={member.user_id || member.user?.id}
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-gray-700 hover:bg-gray-50 transition-colors"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleMentionSelect(member);
                      }}
                    >
                      <AvatarImage
                        src={member.avatar_url || member.user?.avatar_url}
                        alt={name}
                        fallbackText={name}
                        size="xs"
                        className="h-5 w-5 text-[8px]"
                      />
                      <span className="truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex justify-end">
              <Button
                onClick={editingComment ? handleEditComment : handleAddComment}
                disabled={submitting || !newComment.trim()}
                size="sm"
                className="h-7 px-3 text-[11px] font-medium bg-gray-900 text-white hover:bg-gray-800 disabled:bg-gray-200 disabled:text-gray-400"
              >
                {submitting ? "Posting..." : editingComment ? "Update" : "Post"}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Comments list */}
      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="flex gap-2">
                <div className="h-6 w-6 rounded-full bg-gray-200/60 animate-pulse shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-3/4 rounded bg-gray-200/60 animate-pulse" />
                  <div className="h-2.5 w-1/4 rounded bg-gray-200/60 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : threadedComments.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-[12px] text-gray-400 mb-1">No comments yet</p>
            <p className="text-[11px] text-gray-400">Be the first to comment</p>
          </div>
        ) : (
          threadedComments.map((root) => {
            const rootUser = root.user;
            const rootName = rootUser?.full_name || rootUser?.email || "Unknown";

            return (
              <div key={root.id} className="space-y-2">
                <div className="flex gap-2.5 group">
                  <div className="mt-0.5 shrink-0">
                    <AvatarImage
                      src={rootUser?.avatar_url}
                      alt={rootName}
                      fallbackText={rootName}
                      size="xs"
                      className="h-6 w-6 text-[9px]"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="bg-gray-50 rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[12px] font-medium text-gray-800">{rootName}</span>
                        <span className="text-[10px] text-gray-400">{formatDate(root.created_at)}</span>
                        {root.is_edited && (
                          <span className="text-[10px] text-gray-400">(edited)</span>
                        )}
                      </div>
                      <p className="text-[12px] text-gray-700 leading-relaxed">{root.content}</p>
                    </div>
                    <div className="flex gap-2 mt-1 ml-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        className="text-[10px] text-gray-400 hover:text-gray-700"
                        onClick={() => {
                          setEditingComment(null);
                          setNewComment("");
                          if (replyingToId === root.id) {
                            setReplyingToId(null);
                            setReplyText("");
                          } else {
                            setReplyText("");
                            setReplyingToId(root.id);
                          }
                        }}
                      >
                        Reply
                      </button>
                      <button
                        type="button"
                        className="text-[10px] text-gray-400 hover:text-gray-600"
                        onClick={() => startEdit(root)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-[10px] text-gray-400 hover:text-red-500"
                        onClick={() => handleDeleteComment(root.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>

                {root.replies.map((reply) => {
                  const ru = reply.user;
                  const rName = ru?.full_name || ru?.email || "Unknown";
                  return (
                    <div key={reply.id} className="ml-6 pl-3 border-l border-gray-200 flex gap-2.5 group">
                      <div className="mt-0.5 shrink-0">
                        <AvatarImage
                          src={ru?.avatar_url}
                          alt={rName}
                          fallbackText={rName}
                          size="xs"
                          className="h-6 w-6 text-[9px]"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="bg-white border border-gray-100 rounded-lg px-3 py-2">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[12px] font-medium text-gray-800">{rName}</span>
                            <span className="text-[10px] text-gray-400">{formatDate(reply.created_at)}</span>
                            {reply.is_edited && (
                              <span className="text-[10px] text-gray-400">(edited)</span>
                            )}
                          </div>
                          <p className="text-[12px] text-gray-700 leading-relaxed">{reply.content}</p>
                        </div>
                        <div className="flex gap-2 mt-1 ml-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            className="text-[10px] text-gray-400 hover:text-gray-600"
                            onClick={() => startEdit(reply)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="text-[10px] text-gray-400 hover:text-red-500"
                            onClick={() => handleDeleteComment(reply.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {replyingToId === root.id && (
                  <div className="ml-6 pl-3 border-l border-gray-200 space-y-2">
                    <Textarea
                      placeholder="Write a reply..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      rows={2}
                      className="min-h-[44px] resize-none text-[12px] bg-white border border-gray-200 rounded-lg py-2 px-3 placeholder:text-gray-400"
                      autoFocus
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-[11px]"
                        onClick={() => {
                          setReplyingToId(null);
                          setReplyText("");
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 text-[11px] bg-gray-900 text-white hover:bg-gray-800 disabled:bg-gray-200"
                        disabled={submittingReply || !replyText.trim()}
                        onClick={() => void handlePostReply(root.id)}
                      >
                        {submittingReply ? "Posting…" : "Post reply"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
