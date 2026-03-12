"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { createClient, getSafeSession } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Globe,
  Users,
  Lock,
  Link as LinkIcon,
  UserPlus,
  X,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import type { ReviewShare, ReviewShareMode } from "@/lib/types/drive.types";

// Uses DialogPrimitive directly (not ui/dialog) for z-[110] to render above ReviewViewer's z-[100]

interface ShareReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileId: string;
  fileName: string;
  projectId: string;
  /** Called when the share token changes (created or cleared) */
  onShareTokenChange?: (token: string | null) => void;
}

interface ProjectMember {
  user_id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
}

export function ShareReviewModal({
  isOpen,
  onClose,
  fileId,
  fileName,
  projectId,
  onShareTokenChange,
}: ShareReviewModalProps) {
  const [shareMode, setShareMode] = useState<ReviewShareMode>("private");
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shares, setShares] = useState<ReviewShare[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [newSharePermission, setNewSharePermission] = useState<"view" | "comment">("comment"); // "comment" = Editor role
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const supabase = createClient();
  const { user } = useAuth();

  const loadShareSettings = useCallback(async () => {
    setLoading(true);
    try {
      const session = await getSafeSession();
      const headers: HeadersInit = {};
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      // Load file to get review share settings
      const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
        credentials: "include",
        headers,
      });
      if (res.ok) {
        const { file: doc } = await res.json();
        if (doc) {
          setShareMode((doc.share_mode as ReviewShareMode) || "private");
          setShareToken(doc.share_token ?? null);
        }
      }

      // Load existing review shares
      const { data: sharesData } = await supabase
        .from("review_shares")
        .select("*")
        .eq("file_id", fileId);

      // Load team members
      const teamRes = await apiFetch(`/api/projects/${projectId}/team`);
      let members: ProjectMember[] = [];
      if (teamRes.ok) {
        const teamData = await teamRes.json();
        const rawMembers = teamData?.data?.members ?? teamData?.members ?? [];
        members = Array.isArray(rawMembers)
          ? rawMembers.map((m: { id?: string; user_id?: string; email?: string | null; full_name?: string | null; fullName?: string | null; avatar_url?: string | null }) => ({
              user_id: m.user_id ?? m.id ?? "",
              email: (m.email ?? "").trim(),
              full_name: (m.full_name ?? m.fullName ?? "").trim() || undefined,
              avatar_url: m.avatar_url ?? undefined,
            }))
          : [];
      }
      setProjectMembers(members);

      const enrichedShares = (sharesData || []).map((share: ReviewShare) => ({
        ...share,
        user: members?.find((m) => m.user_id === share.user_id),
      }));
      setShares(enrichedShares);
    } catch (error) {
      console.error("Error loading review share settings:", error);
    } finally {
      setLoading(false);
    }
  }, [fileId, projectId, supabase]);

  useEffect(() => {
    if (isOpen) {
      loadShareSettings();
    }
  }, [isOpen, loadShareSettings]);

  const updateShareMode = async (mode: ReviewShareMode) => {
    setSaving(true);
    try {
      const currentUserId = user?.id ?? (user as { user?: { id: string } })?.user?.id;
      if (!currentUserId) {
        toast({ title: "Please sign in to update sharing", variant: "destructive" });
        return;
      }
      let token = shareToken;
      if (mode !== "private" && !token) {
        token = `rv-${fileId.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      }

      const session = await getSafeSession();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/projects/${projectId}/drive/files/${fileId}`, {
        method: "PATCH",
        credentials: "include",
        headers,
        body: JSON.stringify({
          share_mode: mode,
          share_token: mode !== "private" ? token : null,
          shared_at: mode !== "private" ? new Date().toISOString() : null,
          shared_by: mode !== "private" ? currentUserId : null,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update");
      }

      setShareMode(mode);
      const newToken = mode !== "private" ? token : null;
      setShareToken(newToken);
      onShareTokenChange?.(newToken);
      toast({ title: "Review share settings updated" });
    } catch (error) {
      console.error("Error updating review share mode:", error);
      toast({ title: "Failed to update", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const removeShare = async (shareId: string) => {
    try {
      const { error } = await supabase
        .from("review_shares")
        .delete()
        .eq("id", shareId);

      if (error) throw error;

      setShares((prev) => prev.filter((s) => s.id !== shareId));
      toast({ title: "Access removed" });
    } catch (error) {
      console.error("Error removing review share:", error);
    }
  };

  const updateSharePermission = async (shareId: string, permission: "view" | "comment") => {
    try {
      const { error } = await supabase
        .from("review_shares")
        .update({
          can_comment: permission === "comment",
        })
        .eq("id", shareId);

      if (error) throw error;

      setShares((prev) =>
        prev.map((s) =>
          s.id === shareId
            ? { ...s, can_comment: permission === "comment" }
            : s
        )
      );
    } catch (error) {
      console.error("Error updating permission:", error);
      toast({ title: "Failed to update permission", variant: "destructive" });
    }
  };

  const copyLink = () => {
    if (!shareToken) return;
    const url = `${window.location.origin}/share/review/${shareToken}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: "Review link copied to clipboard" });
  };

  const getUserInitials = (u?: ProjectMember, email?: string) => {
    if (u?.full_name) {
      return u.full_name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return (u?.email || email || "?").charAt(0).toUpperCase();
  };

  const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const filteredMembers = useMemo(() => {
    const currentUserId = user?.id ?? (user as { user?: { id: string } })?.user?.id;
    const sharedIds = new Set(shares.map((s) => s.user_id).filter(Boolean));
    return projectMembers.filter((m) => {
      if (m.user_id === currentUserId) return false;
      if (sharedIds.has(m.user_id)) return false;
      if (!memberSearch.trim()) return true;
      const q = memberSearch.toLowerCase();
      return (
        m.email.toLowerCase().includes(q) ||
        (m.full_name?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [projectMembers, memberSearch, shares, user]);

  const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+/.test(s);

  const showInviteOption = useMemo(() => {
    if (!memberSearch.trim() || !looksLikeEmail(memberSearch.trim())) return false;
    const q = memberSearch.trim().toLowerCase();
    const matchesMember = projectMembers.some((m) => m.email.toLowerCase() === q);
    const alreadyShared = shares.some((s) => s.email?.toLowerCase() === q);
    return !matchesMember && !alreadyShared;
  }, [memberSearch, projectMembers, shares]);

  const canSubmitInvite = useMemo(() => {
    return showInviteOption && isValidEmail(memberSearch.trim());
  }, [showInviteOption, memberSearch]);

  const addShareByMember = async (member: ProjectMember) => {
    setSaving(true);
    try {
      if (!user) return;
      const { data, error } = await supabase
        .from("review_shares")
        .insert({
          file_id: fileId,
          user_id: member.user_id,
          email: null,
          can_comment: newSharePermission === "comment",
          invited_by: user?.id ?? (user as { user?: { id: string } })?.user?.id,
        })
        .select()
        .single();
      if (error) throw error;
      setShares((prev) => [...prev, { ...data, user: member }]);
      setMemberSearch("");
      setMemberDropdownOpen(false);
      const roleLabel = newSharePermission === "comment" ? "editor" : "viewer";
      toast({ title: `${member.full_name || member.email} added as ${roleLabel}` });
    } catch (error) {
      console.error("Error adding review share:", error);
      toast({ title: "Failed to add reviewer", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const addShareByEmail = async (email: string) => {
    setSaving(true);
    try {
      if (!user) return;
      const { data, error } = await supabase
        .from("review_shares")
        .insert({
          file_id: fileId,
          user_id: null,
          email: email.trim(),
          can_comment: newSharePermission === "comment",
          invited_by: user?.id ?? (user as { user?: { id: string } })?.user?.id,
        })
        .select()
        .single();
      if (error) throw error;
      setShares((prev) => [...prev, { ...data }]);
      setMemberSearch("");
      setMemberDropdownOpen(false);
      const roleLabel = newSharePermission === "comment" ? "editor" : "viewer";
      toast({ title: `${email} invited as ${roleLabel}` });
    } catch (error) {
      console.error("Error inviting reviewer:", error);
      toast({ title: "Failed to invite reviewer", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        searchInputRef.current &&
        !searchInputRef.current.contains(e.target as Node)
      ) {
        setMemberDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const hasShareLink = shareMode !== "private" && shareToken;

  const getSharePermissionLabel = (share: ReviewShare) => {
    if (share.can_comment) return "Editor";
    return "Viewer";
  };

  const getAccessIcon = () => {
    if (shareMode === "project") return <Users className="h-4 w-4 text-blue-600" />;
    if (shareMode === "public") return <Globe className="h-4 w-4 text-green-600" />;
    return <Lock className="h-4 w-4 text-gray-500" />;
  };

  const getAccessIconBg = () => {
    if (shareMode === "project") return "bg-blue-100";
    if (shareMode === "public") return "bg-green-100";
    return "bg-gray-100";
  };

  const getAccessLabel = () => {
    if (shareMode === "project") return "Project members";
    if (shareMode === "public") return "Anyone with the link";
    return "Private";
  };

  const getAccessDescription = () => {
    if (shareMode === "project") return "Anyone in this project can review with the link";
    if (shareMode === "public") return "Anyone on the internet with the link can review";
    return "Only invited people can access this review";
  };

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[110] bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-[300ms] ease-out" />
        <DialogPrimitive.Content className="fixed left-[50%] top-[50%] z-[110] w-full max-w-lg translate-x-[-50%] translate-y-[-55%] p-0 gap-0 overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-[350ms] ease-out">
          <DialogPrimitive.Title className="sr-only">Share review</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Share the review of &quot;{fileName}&quot; with others</DialogPrimitive.Description>

        {/* Header — Google Drive style */}
        <div className="px-6 pt-5 pb-4">
          <h2 className="text-base font-semibold text-gray-900 truncate">
            Share &ldquo;{fileName}&rdquo;
          </h2>
        </div>

        {loading ? (
          <div className="min-w-0">
            {/* Input skeleton */}
            <div className="px-6 pb-4">
              <div className="h-10 rounded-lg bg-gray-100 animate-pulse" />
            </div>
            {/* People with access skeleton */}
            <div className="px-6 pb-3">
              <div className="h-3.5 w-28 rounded bg-gray-100 animate-pulse mb-3" />
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3 px-2 py-2">
                    <div className="h-8 w-8 rounded-full bg-gray-100 animate-pulse shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-36 rounded bg-gray-100 animate-pulse" />
                      <div className="h-3 w-24 rounded bg-gray-100 animate-pulse" />
                    </div>
                    <div className="h-3.5 w-12 rounded bg-gray-100 animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
            {/* General access skeleton */}
            <div className="px-6 py-3 border-t border-[#E4E7EB]">
              <div className="h-3.5 w-24 rounded bg-gray-100 animate-pulse mb-3" />
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-gray-100 animate-pulse shrink-0" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-20 rounded bg-gray-100 animate-pulse" />
                  <div className="h-3 w-48 rounded bg-gray-100 animate-pulse" />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="min-w-0">
            {/* Add people input */}
            <div className="px-6 pb-4">
              <div className="relative">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      ref={searchInputRef}
                      value={memberSearch}
                      onChange={(e) => {
                        setMemberSearch(e.target.value);
                        setMemberDropdownOpen(true);
                      }}
                      onFocus={() => setMemberDropdownOpen(true)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (canSubmitInvite) {
                            addShareByEmail(memberSearch.trim());
                          } else if (filteredMembers.length === 1) {
                            addShareByMember(filteredMembers[0]);
                          }
                        }
                        if (e.key === "Escape") {
                          setMemberDropdownOpen(false);
                        }
                      }}
                      placeholder="Add people or enter email..."
                      className="h-10 text-sm border-[#E4E7EB] rounded-lg pr-8"
                    />
                    {memberSearch && (
                      <button
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        onClick={() => {
                          setMemberSearch("");
                          setMemberDropdownOpen(false);
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Permission selector for new invites */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="h-10 gap-1 text-xs border-[#E4E7EB] shrink-0">
                        {newSharePermission === "comment" ? "Editor" : "Viewer"}
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-[160px]">
                      <DropdownMenuItem onSelect={() => setNewSharePermission("view")}>
                        <div>
                          <div className="text-sm">Viewer</div>
                          <div className="text-xs text-gray-400">Can view only</div>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setNewSharePermission("comment")}>
                        <div>
                          <div className="text-sm">Editor</div>
                          <div className="text-xs text-gray-400">Can comment, annotate & reply</div>
                        </div>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* Dropdown */}
                {memberDropdownOpen && (
                  <div
                    ref={dropdownRef}
                    className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-[#E4E7EB] rounded-lg shadow-lg max-h-52 overflow-y-auto"
                  >
                    {showInviteOption && (
                      <button
                        type="button"
                        className={`w-full flex items-center gap-3 px-3 py-2.5 transition-colors text-left ${canSubmitInvite ? "hover:bg-gray-50" : "opacity-60 cursor-default"}`}
                        onClick={() => canSubmitInvite && addShareByEmail(memberSearch.trim())}
                        disabled={saving || !canSubmitInvite}
                      >
                        <div className="h-8 w-8 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                          <UserPlus className="h-4 w-4 text-blue-500" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-gray-700 truncate">
                            Invite {memberSearch.trim()}
                          </div>
                          <div className="text-xs text-gray-400">
                            Send as guest reviewer
                          </div>
                        </div>
                      </button>
                    )}

                    {filteredMembers.map((member) => (
                      <button
                        key={member.user_id}
                        type="button"
                        className={`w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 transition-colors text-left ${showInviteOption ? "border-t border-[#E4E7EB]" : ""}`}
                        onClick={() => addShareByMember(member)}
                        disabled={saving}
                      >
                        <Avatar className="h-8 w-8 shrink-0">
                          <AvatarImage src={member.avatar_url} />
                          <AvatarFallback className="text-xs bg-gray-100 text-gray-500">
                            {getUserInitials(member)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-gray-700 truncate">
                            {member.full_name || member.email}
                          </div>
                          {member.full_name && (
                            <div className="text-xs text-gray-400 truncate">
                              {member.email}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}

                    {filteredMembers.length === 0 && !showInviteOption && (
                      <div className="px-3 py-4 text-sm text-gray-400 text-center">
                        {memberSearch.trim()
                          ? "No matching members — enter a full email to invite externally"
                          : "All project members already have access"}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* People with access */}
            <div className="px-6 pb-3">
              <p className="text-xs font-medium text-gray-500 mb-2">People with access</p>
              <div className="space-y-0.5 max-h-48 overflow-y-auto">
                {/* Owner (current user) */}
                {user && (
                  <div className="flex items-center gap-3 px-2 py-2 rounded-lg">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={(user as { avatar_url?: string })?.avatar_url} />
                      <AvatarFallback className="text-xs bg-gray-100 text-gray-500">
                        {getUserInitials(undefined, (user as { email?: string })?.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-700 truncate">
                        {(user as { full_name?: string })?.full_name || (user as { email?: string })?.email || "You"}{" "}
                        <span className="text-gray-400 font-normal">(you)</span>
                      </div>
                      {(user as { full_name?: string })?.full_name && (
                        <div className="text-xs text-gray-400 truncate">
                          {(user as { email?: string })?.email}
                        </div>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 shrink-0">Owner</span>
                  </div>
                )}

                {/* Shared reviewers */}
                {shares.map((share) => (
                  <div
                    key={share.id}
                    className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={share.user?.avatar_url} />
                      <AvatarFallback className="text-xs bg-gray-100 text-gray-500">
                        {getUserInitials(share.user as ProjectMember | undefined, share.email || undefined)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-700 truncate">
                        {share.user?.full_name || share.user?.email || share.email}
                        {!share.user && share.email && (
                          <span className="ml-1.5 text-[10px] font-medium text-amber-600 bg-amber-50 rounded px-1 py-0.5">
                            Guest
                          </span>
                        )}
                      </div>
                      {share.user?.full_name && (
                        <div className="text-xs text-gray-400 truncate">
                          {share.user.email}
                        </div>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="flex items-center gap-1 text-xs text-gray-600 hover:text-gray-900 rounded px-2 py-1 hover:bg-gray-100 transition-colors shrink-0">
                          {getSharePermissionLabel(share)}
                          <ChevronDown className="h-3 w-3" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-[160px]">
                        <DropdownMenuItem
                          onSelect={() => updateSharePermission(share.id, "view")}
                          className={!share.can_comment ? "font-medium" : ""}
                        >
                          <div>
                            <div className="text-sm">Viewer</div>
                            <div className="text-xs text-gray-400">Can view only</div>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => updateSharePermission(share.id, "comment")}
                          className={share.can_comment ? "font-medium" : ""}
                        >
                          <div>
                            <div className="text-sm">Editor</div>
                            <div className="text-xs text-gray-400">Can comment, annotate & reply</div>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => removeShare(share.id)}
                          className="text-red-600 focus:text-red-600"
                        >
                          Remove access
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ))}

                {shares.length === 0 && (
                  <div className="px-2 py-2 text-xs text-gray-400">
                    No one else has access
                  </div>
                )}
              </div>
            </div>

            {/* General access */}
            <div className="px-6 py-3 border-t border-[#E4E7EB]">
              <p className="text-xs font-medium text-gray-500 mb-2">General access</p>
              <div className="flex items-start gap-3">
                <div className={`h-9 w-9 rounded-full ${getAccessIconBg()} flex items-center justify-center shrink-0 mt-0.5`}>
                  {getAccessIcon()}
                </div>
                <div className="flex-1 min-w-0">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        className="flex items-center gap-1 text-sm font-medium text-gray-700 hover:text-gray-900 rounded px-1 -ml-1 py-0.5 hover:bg-gray-100 transition-colors"
                        disabled={saving}
                      >
                        {getAccessLabel()}
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-[200px]">
                      <DropdownMenuItem onSelect={() => updateShareMode("private")}>
                        <Lock className="h-4 w-4 mr-2 text-gray-400" />
                        <div>
                          <div className={`text-sm ${shareMode === "private" ? "font-medium" : ""}`}>Private</div>
                          <div className="text-xs text-gray-400">Only invited people</div>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => updateShareMode("project")}>
                        <Users className="h-4 w-4 mr-2 text-blue-500" />
                        <div>
                          <div className={`text-sm ${shareMode === "project" ? "font-medium" : ""}`}>Project members</div>
                          <div className="text-xs text-gray-400">Anyone in this project</div>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => updateShareMode("public")}>
                        <Globe className="h-4 w-4 mr-2 text-green-500" />
                        <div>
                          <div className={`text-sm ${shareMode === "public" ? "font-medium" : ""}`}>Anyone with the link</div>
                          <div className="text-xs text-gray-400">Anyone on the internet</div>
                        </div>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <p className="text-xs text-gray-400 mt-0.5 ml-1">{getAccessDescription()}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer — Google Drive style: Copy link left, Done right */}
        <div className="px-6 py-3 border-t border-[#E4E7EB] flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 text-sm border-[#E4E7EB]"
            onClick={copyLink}
            disabled={!hasShareLink}
          >
            <LinkIcon className="h-3.5 w-3.5" />
            {copied ? "Copied!" : "Copy link"}
          </Button>
          <Button
            type="button"
            size="sm"
            className="bg-gray-900 text-white hover:bg-gray-800"
            onClick={onClose}
          >
            Done
          </Button>
        </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
