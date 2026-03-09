"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  PageLayout,
  PageNavbar,
  PageContent,
  PageContentFullHeight,
} from "@/components/page-layout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  ChevronUp,
  MessageSquare,
  Loader2,
  List,
  Columns3,
  Send,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";

const KLOUDBOARD_ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

interface FeedbackPost {
  id: string;
  title: string | null;
  message: string;
  category: string;
  status: string;
  vote_count: number;
  created_at: string;
  user_id: string;
}

const STATUSES = [
  { key: "open", label: "Open", color: "bg-gray-100 text-gray-600" },
  { key: "planned", label: "Planned", color: "bg-blue-50 text-blue-600" },
  { key: "in_progress", label: "In Progress", color: "bg-amber-50 text-amber-600" },
  { key: "completed", label: "Completed", color: "bg-green-50 text-green-600" },
] as const;

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

// --- Inline submit form (always visible at top) ---
function InlineSubmitForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async () => {
    if (!message.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message.trim() }),
      });
      if (!res.ok) throw new Error("Failed to submit");
      setMessage("");
      onSubmitted();
      toast({ title: "Feedback submitted!" });
    } catch {
      toast({ title: "Failed to submit", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      <Textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            handleSubmit();
          }
        }}
        placeholder="Share an idea, report a bug, or suggest an improvement..."
        className="min-h-[120px] resize-none rounded-lg border-[#E4E7EB] bg-[#fbfbfb] text-sm"
      />
      <Button
        onClick={handleSubmit}
        disabled={!message.trim() || submitting}
        className="w-full bg-gray-900 text-white hover:bg-gray-800 gap-1.5"
      >
        {submitting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Send className="h-4 w-4" />
        )}
        Submit Feedback
      </Button>
    </div>
  );
}

// --- Feedback card (shared between list + kanban) ---
function FeedbackCard({
  post,
  voted,
  onVote,
  onDelete,
  isOwner,
  compact,
}: {
  post: FeedbackPost;
  voted: boolean;
  onVote: () => void;
  onDelete?: () => void;
  isOwner?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "group w-full text-left bg-white border rounded-xl transition-colors flex gap-3 relative",
        compact ? "px-3 py-2.5 rounded-lg gap-2.5" : "px-4 py-3",
        voted
          ? "border-gray-900 bg-gray-50"
          : "border-[#E4E7EB] hover:border-gray-300"
      )}
    >
      <button
        onClick={onVote}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border font-semibold shrink-0 transition-colors cursor-pointer",
          compact ? "w-8 h-10 rounded-md text-xs" : "w-10 h-12 text-sm",
          voted
            ? "bg-gray-900 border-gray-900 text-white"
            : "bg-white border-[#E4E7EB] text-gray-600 hover:border-gray-300"
        )}
      >
        <ChevronUp
          className={cn(
            "-mb-0.5",
            compact ? "h-3 w-3" : "h-3.5 w-3.5",
            voted ? "text-white" : "text-gray-400"
          )}
        />
        {post.vote_count}
      </button>
      <div className="flex-1 min-w-0 py-0.5">
        <p
          className={cn(
            "font-medium text-gray-900 leading-snug",
            compact ? "text-xs line-clamp-2" : "text-sm"
          )}
        >
          {post.title || post.message.slice(0, 100)}
        </p>
        {!compact && post.title && (
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
            {post.message}
          </p>
        )}
        <p className={cn("text-gray-400 mt-1", compact ? "text-[10px]" : "text-[11px]")}>
          {timeAgo(post.created_at)}
        </p>
      </div>
      {isOwner && onDelete && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className={cn(
            "absolute top-2 right-2 rounded-md p-1 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-500 hover:bg-red-50 cursor-pointer",
            compact ? "top-1.5 right-1.5" : "top-2 right-2"
          )}
          title="Delete your feedback"
        >
          <Trash2 className={cn(compact ? "h-3 w-3" : "h-3.5 w-3.5")} />
        </button>
      )}
    </div>
  );
}

// --- List View ---
function ListView({
  feedback,
  userVotes,
  currentUserId,
  onVote,
  onDelete,
}: {
  feedback: FeedbackPost[];
  userVotes: Set<string>;
  currentUserId: string | undefined;
  onVote: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  if (feedback.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="h-11 w-11 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-3">
          <MessageSquare className="h-5 w-5 text-gray-400" />
        </div>
        <p className="text-sm font-medium text-gray-900 mb-1">No feedback yet</p>
        <p className="text-sm text-gray-500">Use the form above to share your ideas</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {feedback.map((post) => (
        <FeedbackCard
          key={post.id}
          post={post}
          voted={userVotes.has(post.id)}
          isOwner={currentUserId === post.user_id}
          onVote={() => onVote(post.id)}
          onDelete={() => onDelete(post.id)}
        />
      ))}
    </div>
  );
}

// --- Kanban View ---
function KanbanView({
  feedback,
  userVotes,
  currentUserId,
  onVote,
  onDelete,
  onStatusChange,
  isAdmin,
}: {
  feedback: FeedbackPost[];
  userVotes: Set<string>;
  currentUserId: string | undefined;
  onVote: (id: string) => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: string) => void;
  isAdmin: boolean;
}) {
  const handleDragStart = (e: React.DragEvent, postId: string) => {
    if (!isAdmin) { e.preventDefault(); return; }
    e.dataTransfer.setData("text/plain", postId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!isAdmin) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e: React.DragEvent, status: string) => {
    if (!isAdmin) return;
    e.preventDefault();
    const postId = e.dataTransfer.getData("text/plain");
    if (postId) onStatusChange(postId, status);
  };

  return (
    <div className="flex gap-4 h-full overflow-x-auto pb-4">
      {STATUSES.map((col) => {
        const items = feedback
          .filter((p) => p.status === col.key)
          .sort((a, b) => b.vote_count - a.vote_count);

        return (
          <div
            key={col.key}
            className="flex-1 min-w-[260px] max-w-[340px] flex flex-col"
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.key)}
          >
            <div className="flex items-center gap-2 mb-3 px-1">
              <span className={cn("text-xs font-semibold px-2 py-0.5 rounded-full", col.color)}>
                {col.label}
              </span>
              <span className="text-xs text-gray-400">{items.length}</span>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto rounded-xl bg-gray-50/50 p-2 border border-[#E4E7EB]/50">
              {items.length === 0 ? (
                <p className="text-xs text-gray-300 text-center py-8">
                  {isAdmin ? "Drag items here" : "No items yet"}
                </p>
              ) : (
                items.map((post) => (
                  <div
                    key={post.id}
                    draggable={isAdmin}
                    onDragStart={(e) => handleDragStart(e, post.id)}
                    className={isAdmin ? "cursor-grab active:cursor-grabbing" : ""}
                  >
                    <FeedbackCard
                      post={post}
                      voted={userVotes.has(post.id)}
                      isOwner={currentUserId === post.user_id}
                      onVote={() => onVote(post.id)}
                      onDelete={() => onDelete(post.id)}
                      compact
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// --- Loading skeleton ---
function LoadingSkeleton() {
  return (
    <div className="max-w-2xl mx-auto space-y-2">
      {[...Array(4)].map((_, i) => (
        <div
          key={i}
          className="bg-white border border-[#E4E7EB] rounded-xl p-4 animate-pulse flex gap-3"
        >
          <div className="w-10 h-12 bg-gray-100 rounded-lg shrink-0" />
          <div className="flex-1 space-y-2 py-1">
            <div className="h-3.5 bg-gray-100 rounded w-3/5" />
            <div className="h-3 bg-gray-50 rounded w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Main Page ---
export default function FeedbackPage() {
  const [feedback, setFeedback] = useState<FeedbackPost[]>([]);
  const [userVotes, setUserVotes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"list" | "board">("list");
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = KLOUDBOARD_ADMIN_EMAILS.includes(user?.email?.toLowerCase() ?? "");

  const fetchFeedback = useCallback(async () => {
    try {
      const res = await fetch("/api/feedback?sort=votes");
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setFeedback(data.feedback || []);
      setUserVotes(new Set(data.userVotes || []));
    } catch {
      toast({ title: "Failed to load feedback", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeedback();
  }, [fetchFeedback]);

  // Refresh when feedback is submitted from the sidebar widget
  useEffect(() => {
    const handler = () => fetchFeedback();
    window.addEventListener("feedbackSubmitted", handler);
    return () => window.removeEventListener("feedbackSubmitted", handler);
  }, [fetchFeedback]);

  // Ref to block concurrent API calls per feedback ID (synchronous check, no re-render)
  const votingRef = useRef<Set<string>>(new Set());

  const handleVote = async (id: string) => {
    if (votingRef.current.has(id)) return; // drop click if one is in-flight
    votingRef.current.add(id);

    const wasVoted = userVotes.has(id);

    // Optimistic UI update
    setUserVotes((prev) => {
      const next = new Set(prev);
      if (wasVoted) next.delete(id);
      else next.add(id);
      return next;
    });
    setFeedback((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, vote_count: f.vote_count + (wasVoted ? -1 : 1) } : f
      )
    );

    try {
      const res = await fetch(`/api/feedback/${id}/vote`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to vote");
    } catch {
      // Revert optimistic update
      setUserVotes((prev) => {
        const next = new Set(prev);
        if (wasVoted) next.add(id);
        else next.delete(id);
        return next;
      });
      setFeedback((prev) =>
        prev.map((f) =>
          f.id === id ? { ...f, vote_count: f.vote_count + (wasVoted ? 1 : -1) } : f
        )
      );
      toast({ title: "Failed to vote", variant: "destructive" });
    } finally {
      votingRef.current.delete(id);
    }
  };

  const handleDelete = async (id: string) => {
    const post = feedback.find((f) => f.id === id);
    if (!post || post.user_id !== user?.id) return;

    // Optimistic removal
    setFeedback((prev) => prev.filter((f) => f.id !== id));

    try {
      const res = await fetch(`/api/feedback/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      toast({ title: "Feedback deleted" });
    } catch {
      // Revert
      setFeedback((prev) => [...prev, post].sort((a, b) => b.vote_count - a.vote_count));
      toast({ title: "Failed to delete", variant: "destructive" });
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const prev = feedback.find((f) => f.id === id);
    if (!prev || prev.status === status) return;

    setFeedback((items) => items.map((f) => (f.id === id ? { ...f, status } : f)));

    try {
      const res = await fetch(`/api/feedback/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to update");
    } catch {
      setFeedback((items) => items.map((f) => (f.id === id ? { ...f, status: prev.status } : f)));
      toast({ title: "Failed to update status", variant: "destructive" });
    }
  };

  const isBoard = view === "board";

  return (
    <PageLayout>
      <PageNavbar
        title="Feedback"
        actions={
          <div className="flex items-center bg-gray-100 rounded-lg p-1 gap-0.5">
            <button
              onClick={() => setView("list")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                !isBoard
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              )}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              onClick={() => setView("board")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                isBoard
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              )}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Board
            </button>
          </div>
        }
      />

      {isBoard ? (
        <PageContentFullHeight>
          <div className="flex h-full">
            {/* Left sidebar: submit form */}
            <div className="w-[340px] shrink-0 border-r border-[#E4E7EB] p-5 overflow-y-auto bg-white">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-gray-900">Add Feedback</h3>
                <p className="text-xs text-gray-500 mt-0.5">Share ideas, bugs, or suggestions</p>
              </div>
              <InlineSubmitForm onSubmitted={fetchFeedback} />
            </div>
            {/* Kanban columns */}
            <div className="flex-1 px-4 py-4 overflow-x-auto">
              {loading ? <LoadingSkeleton /> : (
                <KanbanView
                  feedback={feedback}
                  userVotes={userVotes}
                  currentUserId={user?.id}
                  onVote={handleVote}
                  onDelete={handleDelete}
                  onStatusChange={handleStatusChange}
                  isAdmin={isAdmin}
                />
              )}
            </div>
          </div>
        </PageContentFullHeight>
      ) : (
        <PageContent>
          <div className="max-w-2xl mx-auto space-y-6">
            {/* Always-visible submit form */}
            <InlineSubmitForm onSubmitted={fetchFeedback} />

            {/* Feedback list */}
            {loading ? <LoadingSkeleton /> : (
              <ListView
                feedback={feedback}
                userVotes={userVotes}
                currentUserId={user?.id}
                onVote={handleVote}
                onDelete={handleDelete}
              />
            )}
          </div>
        </PageContent>
      )}
    </PageLayout>
  );
}
