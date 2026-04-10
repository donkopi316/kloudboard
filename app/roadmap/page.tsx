"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea"; // used by admin inline add
import {
  ChevronUp,
  Loader2,
  ArrowUp,
  Plus,
  Trash2,
  GripVertical,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { useRouter } from "next/navigation";
import { MarketingFooter } from "@/components/marketing-footer";

const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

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
  { key: "planned", label: "Planned", dotColor: "bg-blue-500", headerBorder: "border-blue-500/20" },
  { key: "in_progress", label: "In Progress", dotColor: "bg-amber-500", headerBorder: "border-amber-500/20" },
  { key: "completed", label: "Shipped", dotColor: "bg-emerald-500", headerBorder: "border-emerald-500/20" },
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

export default function RoadmapPage() {
  const [feedback, setFeedback] = useState<FeedbackPost[]>([]);
  const [userVotes, setUserVotes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();
  const router = useRouter();
  const votingRef = useRef<Set<string>>(new Set());
  const isAdmin = ADMIN_EMAILS.includes(user?.email?.toLowerCase() ?? "");

  // Admin inline add state — keyed by column
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [adminTitle, setAdminTitle] = useState("");
  const [adminDesc, setAdminDesc] = useState("");
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  const fetchFeedback = useCallback(async () => {
    try {
      const res = await fetch("/api/feedback?sort=votes");
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setFeedback(data.feedback || []);
      setUserVotes(new Set(data.userVotes || []));
    } catch {
      // silent fail on public page
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFeedback();
  }, [fetchFeedback]);

  const handleVote = async (id: string) => {
    if (!user) {
      router.push("/login?redirect=%2Froadmap");
      return;
    }
    if (votingRef.current.has(id)) return;
    votingRef.current.add(id);

    const wasVoted = userVotes.has(id);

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

  // User feature request — goes to Discord + GitHub only, not displayed on roadmap
  const handleSubmit = async () => {
    if (!message.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message.trim(), pageUrl: window.location.href }),
      });
      if (!res.ok) throw new Error("Failed to submit");
      setMessage("");
      toast({ title: "Feedback sent!", description: "Thanks for helping us improve kloudboard." });
    } catch {
      toast({ title: "Failed to submit", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // Admin: add item directly to a column
  const handleAdminAdd = async (status: string) => {
    if (!adminTitle.trim()) return;
    setAdminSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: adminTitle.trim(),
          message: adminDesc.trim() || adminTitle.trim(),
          category: "roadmap",
        }),
      });
      if (!res.ok) throw new Error("Failed to create");
      const { data } = await res.json();

      // Set the status immediately
      if (data?.id) {
        await fetch(`/api/feedback/${data.id}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
      }

      setAdminTitle("");
      setAdminDesc("");
      setAddingTo(null);
      fetchFeedback();
      toast({ title: "Item added to roadmap" });
    } catch {
      toast({ title: "Failed to add item", variant: "destructive" });
    } finally {
      setAdminSubmitting(false);
    }
  };

  // Admin: drag between columns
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

  const handleDrop = async (e: React.DragEvent, status: string) => {
    if (!isAdmin) return;
    e.preventDefault();
    const postId = e.dataTransfer.getData("text/plain");
    if (!postId) return;

    const prev = feedback.find((f) => f.id === postId);
    if (!prev || prev.status === status) return;

    setFeedback((items) => items.map((f) => (f.id === postId ? { ...f, status } : f)));

    try {
      const res = await fetch(`/api/feedback/${postId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to update");
    } catch {
      setFeedback((items) => items.map((f) => (f.id === postId ? { ...f, status: prev.status } : f)));
      toast({ title: "Failed to move item", variant: "destructive" });
    }
  };

  // Admin: delete item
  const handleDelete = async (id: string) => {
    const post = feedback.find((f) => f.id === id);
    if (!post) return;

    setFeedback((prev) => prev.filter((f) => f.id !== id));

    try {
      const res = await fetch(`/api/feedback/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
    } catch {
      if (post) setFeedback((prev) => [...prev, post].sort((a, b) => b.vote_count - a.vote_count));
      toast({ title: "Failed to delete", variant: "destructive" });
    }
  };

  // Only show roadmap items (admin-added) in columns, not user feedback
  const roadmapItems = feedback.filter((f) => f.category === "roadmap");

  return (
    <div className="h-screen overflow-y-auto bg-[#F0F2F8]">
      <div className="min-h-screen">
      {/* Blue gradient hero header */}
      <div className="relative bg-gradient-to-b from-[#2563eb] via-[#3b82f6] to-[#60a5fa] pb-16">
        <nav className="relative z-10 w-full px-6 md:px-12 py-6 flex items-center justify-between gap-8">
          <div className="w-8 sm:hidden" />
          <Link href="/" className="inline-flex items-center gap-2.5">
            <Image src="/logo-inverted.png" alt="kloudboard" width={32} height={32} className="object-contain" />
            <span className="text-lg font-semibold text-white">kloudboard</span>
          </Link>
          <div className="hidden sm:flex items-center gap-8">
            <Link href="/pricing" className="text-sm text-white/90 hover:text-white transition-colors">Pricing</Link>
            <Link href="/roadmap" className="text-sm font-medium text-white transition-colors">Roadmap</Link>
            <Link href="/#features" className="text-sm text-white/90 hover:text-white transition-colors">Features</Link>
            <Link href="/#pricing" className="text-sm text-white/90 hover:text-white transition-colors">Beta Benefits</Link>
            <Link href="/#faq" className="text-sm text-white/90 hover:text-white transition-colors">FAQ</Link>
            <a href={user ? "/dashboard" : "/login"} className="text-sm font-medium text-white bg-white/20 hover:bg-white/30 backdrop-blur-sm px-4 py-2 rounded-full border border-white/30 transition-colors">
              Dashboard
            </a>
          </div>
          <button className="sm:hidden w-8 h-8 flex items-center justify-center text-white" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            ) : (
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            )}
          </button>
        </nav>

        {mobileMenuOpen && (
          <div className="sm:hidden absolute top-16 left-4 right-4 z-50 bg-white shadow-lg rounded-xl overflow-hidden border border-gray-200">
            <Link href="/" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-700 hover:bg-gray-50 border-b border-gray-100">Home</Link>
            <Link href="/pricing" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-700 hover:bg-gray-50 border-b border-gray-100">Pricing</Link>
            <Link href="/roadmap" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-900 font-medium hover:bg-gray-50 border-b border-gray-100">Roadmap</Link>
            <Link href="/#faq" onClick={() => setMobileMenuOpen(false)} className="block px-6 py-4 text-gray-700 hover:bg-gray-50">FAQ</Link>
          </div>
        )}

        <div className="relative z-10 pt-10 md:pt-16 pb-4 px-6 text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight mb-3" style={{ textShadow: "0 2px 10px rgba(0,0,0,0.1)" }}>
            Roadmap
          </h1>
          <p className="text-base text-white/70 max-w-md mx-auto">
            See what we&apos;re building. Vote on what matters most to you.
          </p>
        </div>

        {/* Wave transition */}
        <div className="absolute bottom-0 left-0 right-0">
          <svg viewBox="0 0 1440 60" className="w-full" preserveAspectRatio="none">
            <path fill="#F0F2F8" d="M0,30 C360,60 720,0 1080,30 C1260,45 1350,35 1440,30 L1440,60 L0,60 Z" />
          </svg>
        </div>
      </div>

      {/* Feedback input — always visible as a chat box */}
      <div className="max-w-3xl mx-auto px-6 pb-8">
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="flex items-end gap-2 p-3">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!user) {
                    router.push("/login?redirect=%2Froadmap");
                    return;
                  }
                  handleSubmit();
                }
              }}
              placeholder="Request a feature or give feedback..."
              rows={1}
              className="flex-1 resize-none bg-transparent text-sm text-gray-900 placeholder:text-gray-400 px-2 py-2 focus:outline-none"
              style={{ minHeight: "40px", maxHeight: "120px" }}
              onInput={(e) => {
                const target = e.target as HTMLTextAreaElement;
                target.style.height = "40px";
                target.style.height = Math.min(target.scrollHeight, 120) + "px";
              }}
            />
            <button
              onClick={() => {
                if (!user) {
                  router.push("/login?redirect=%2Froadmap");
                  return;
                }
                handleSubmit();
              }}
              disabled={!message.trim() || submitting}
              className="shrink-0 h-9 w-9 rounded-lg bg-gray-900 text-white flex items-center justify-center hover:bg-gray-800 transition-colors disabled:opacity-30 disabled:hover:bg-gray-900"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Status columns — only admin-added roadmap items */}
      <section className="px-6 pb-20">
        <div className="max-w-5xl mx-auto">
          {loading ? (
            <LoadingSkeleton />
          ) : (
            <div className="grid md:grid-cols-3 gap-5">
              {STATUSES.map((col) => {
                const items = roadmapItems
                  .filter((f) => f.status === col.key)
                  .sort((a, b) => b.vote_count - a.vote_count);

                return (
                  <div
                    key={col.key}
                    className="bg-white rounded-2xl shadow-sm overflow-hidden"
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, col.key)}
                  >
                    {/* Column header */}
                    <div className={cn("flex items-center justify-between px-5 py-4 border-b", col.headerBorder)}>
                      <div className="flex items-center gap-2.5">
                        <span className={cn("h-2 w-2 rounded-full", col.dotColor)} />
                        <span className="text-sm font-semibold text-gray-900">{col.label}</span>
                      </div>
                      <span className="text-xs font-medium text-gray-400 bg-gray-100 h-5 min-w-[20px] flex items-center justify-center rounded-md px-1.5">
                        {items.length}
                      </span>
                    </div>

                    <div className="p-3 space-y-2 min-h-[120px]">
                      {items.length === 0 && !isAdmin && (
                        <div className="flex items-center justify-center h-[100px]">
                          <p className="text-xs text-gray-300">No items yet</p>
                        </div>
                      )}
                      {items.map((post) => (
                        <div
                          key={post.id}
                          draggable={isAdmin}
                          onDragStart={(e) => handleDragStart(e, post.id)}
                          className={isAdmin ? "cursor-grab active:cursor-grabbing" : ""}
                        >
                          <RoadmapCard
                            post={post}
                            voted={userVotes.has(post.id)}
                            onVote={() => handleVote(post.id)}
                            isAdmin={isAdmin}
                            onDelete={() => handleDelete(post.id)}
                          />
                        </div>
                      ))}

                      {/* Admin: add item inline */}
                      {isAdmin && (
                        addingTo === col.key ? (
                          <div className="border border-gray-200 rounded-xl p-3 bg-gray-50 space-y-2">
                            <Input
                              value={adminTitle}
                              onChange={(e) => setAdminTitle(e.target.value)}
                              placeholder="Title"
                              className="h-9 text-sm border-gray-200"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAdminAdd(col.key);
                                }
                                if (e.key === "Escape") {
                                  setAddingTo(null);
                                  setAdminTitle("");
                                  setAdminDesc("");
                                }
                              }}
                            />
                            <Textarea
                              value={adminDesc}
                              onChange={(e) => setAdminDesc(e.target.value)}
                              placeholder="Description (optional)"
                              className="min-h-[60px] resize-none text-sm border-gray-200"
                            />
                            <div className="flex gap-2 justify-end">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => { setAddingTo(null); setAdminTitle(""); setAdminDesc(""); }}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                className="bg-gray-900 text-white hover:bg-gray-800 rounded-full"
                                disabled={!adminTitle.trim() || adminSubmitting}
                                onClick={() => handleAdminAdd(col.key)}
                              >
                                {adminSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setAddingTo(col.key); setAdminTitle(""); setAdminDesc(""); }}
                            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-gray-200 hover:border-gray-300 hover:bg-gray-50 transition-colors text-xs text-gray-400 hover:text-gray-500"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add item
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      </div>

      <MarketingFooter />
    </div>
  );
}

function RoadmapCard({
  post,
  voted,
  onVote,
  isAdmin,
  onDelete,
}: {
  post: FeedbackPost;
  voted: boolean;
  onVote: () => void;
  isAdmin?: boolean;
  onDelete?: () => void;
}) {
  return (
    <div
      className={cn(
        "group flex gap-3 px-3.5 py-3 rounded-xl transition-all relative",
        voted ? "bg-gray-900/[0.03] ring-1 ring-gray-900/10" : "hover:bg-gray-50"
      )}
    >
      {isAdmin && (
        <div className="absolute left-0.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
          <GripVertical className="h-3.5 w-3.5 text-gray-300" />
        </div>
      )}
      <button
        onClick={onVote}
        className={cn(
          "flex flex-col items-center justify-center rounded-lg font-semibold text-xs shrink-0 w-9 h-11 transition-all cursor-pointer",
          voted
            ? "bg-gray-900 text-white shadow-sm"
            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
        )}
      >
        <ChevronUp className={cn("h-3 w-3 -mb-px", voted ? "text-white" : "text-gray-400")} />
        {post.vote_count}
      </button>
      <div className="flex-1 min-w-0 py-0.5">
        <p className="text-[13px] font-medium text-gray-900 leading-snug">
          {post.title || post.message.slice(0, 120)}
        </p>
        {post.title && (
          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">{post.message}</p>
        )}
        <p className="text-[11px] text-gray-400 mt-1.5">{timeAgo(post.created_at)}</p>
      </div>
      {isAdmin && onDelete && (
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className="absolute top-2 right-2 rounded-md p-1 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-500 hover:bg-red-50"
          title="Delete"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="grid md:grid-cols-3 gap-5">
      {[0, 1, 2].map((col) => (
        <div key={col} className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 py-4 border-b border-gray-100">
            <div className="h-2 w-2 bg-gray-200 rounded-full" />
            <div className="h-4 w-20 bg-gray-100 rounded" />
          </div>
          <div className="p-3 space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="border border-gray-100 rounded-xl p-4 animate-pulse flex gap-3">
                <div className="w-10 h-12 bg-gray-100 rounded-lg shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3.5 bg-gray-100 rounded w-4/5" />
                  <div className="h-3 bg-gray-50 rounded w-3/5" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
