"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { createClient, getSafeSession } from "@/lib/supabase/client";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
  Copy,
  Check,
  Link as LinkIcon,
  UserPlus,
  X,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";

interface ShareDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  documentName: string;
  projectId: string;
  /** When false, only "People with access" is shown (read-only). Share button should be hidden for non-owners. */
  canManageShare?: boolean;
}

interface ProjectMember {
  user_id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
}

interface DocumentShare {
  id: string;
  user_id?: string;
  email?: string;
  can_edit: boolean;
  can_comment: boolean;
  user?: ProjectMember;
}

type ShareMode = "private" | "project" | "public" | "specific";
type DisplayMode = "private" | "project" | "public";

function toDisplayMode(mode: ShareMode): DisplayMode {
  if (mode === "specific") return "private";
  return mode;
}

export function ShareDocumentModal({
  isOpen,
  onClose,
  documentId,
  documentName,
  projectId,
  canManageShare = true,
}: ShareDocumentModalProps) {
  const [shareMode, setShareMode] = useState<ShareMode>("private");
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shares, setShares] = useState<DocumentShare[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [newSharePermission, setNewSharePermission] = useState<"view" | "comment" | "edit">("comment");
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

      // Kick off all network calls in parallel to reduce perceived latency
      const filePromise = fetch(`/api/projects/${projectId}/drive/files/${documentId}`, {
        credentials: "include",
        headers,
      });

      const sharesPromise = supabase
        .from("document_shares")
        .select("*")
        .eq("document_id", documentId);

      const teamPromise = apiFetch(`/api/projects/${projectId}/team`);

      const [fileRes, sharesResult, teamRes] = await Promise.all([
        filePromise,
        sharesPromise,
        teamPromise,
      ]);

      // File / share mode
      if (fileRes.ok) {
        const { file: doc } = await fileRes.json();
        if (doc) {
          setShareMode((doc.share_mode as ShareMode) || "private");
          setShareToken(doc.share_token ?? null);
        }
      }

      // Shares
      const { data: sharesData } = sharesResult as { data: any[] | null };

      // Team members
      let members: { user_id: string; email: string; full_name?: string; avatar_url?: string }[] = [];
      if (teamRes.ok) {
        const teamData = await teamRes.json();
        const rawMembers = teamData?.data?.members ?? teamData?.members ?? [];
        members = Array.isArray(rawMembers)
          ? rawMembers.map(
            (m: {
              id?: string;
              user_id?: string;
              email?: string | null;
              full_name?: string | null;
              fullName?: string | null;
              avatar_url?: string | null;
            }) => ({
              user_id: m.user_id ?? m.id ?? "",
              email: (m.email ?? "").trim(),
              full_name: (m.full_name ?? m.fullName ?? "").trim() || undefined,
              avatar_url: m.avatar_url ?? undefined,
            }),
          )
          : [];
      }
      setProjectMembers(members);

      const enrichedShares = (sharesData || []).map((share) => ({
        ...share,
        user: members?.find((m) => m.user_id === share.user_id),
      }));
      setShares(enrichedShares);
    } catch (error) {
      console.error("Error loading share settings:", error);
    } finally {
      setLoading(false);
    }
  }, [documentId, projectId, supabase]);

  useEffect(() => {
    if (isOpen) {
      loadShareSettings();
    }
  }, [isOpen, loadShareSettings]);

  const updateShareMode = async (mode: ShareMode) => {
    setSaving(true);
    try {
      const currentUserId = user?.id ?? (user as { user?: { id: string } })?.user?.id;
      if (!currentUserId) {
        toast({ title: "Please sign in to update sharing", variant: "destructive" });
        return;
      }
      let token = shareToken;
      if (mode !== "private" && !token) {
        token = `${documentId.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      }

      const session = await getSafeSession();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/projects/${projectId}/drive/files/${documentId}`, {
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
      setShareToken(mode !== "private" ? token : null);
      toast({ title: "Share settings updated" });
    } catch (error) {
      console.error("Error updating share mode:", error);
      toast({ title: "Failed to update", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const removeShare = async (share: DocumentShare) => {
    try {
      const { error } = await supabase
        .from("document_shares")
        .delete()
        .eq("id", share.id);

      if (error) throw error;

      // Optimistically remove this entry from local state
      setShares((prev) => prev.filter((s) => s.id !== share.id));
      toast({ title: "Access removed" });

      // Reload from server to ensure no stale duplicates remain
      await loadShareSettings();
    } catch (error) {
      console.error("Error removing share:", error);
      toast({ title: "Failed to remove access", variant: "destructive" });
    }
  };

  const updateSharePermission = async (shareId: string, permission: "view" | "comment" | "edit") => {
    try {
      const { error } = await supabase
        .from("document_shares")
        .update({
          can_edit: permission === "edit",
          can_comment: permission !== "view",
        })
        .eq("id", shareId);

      if (error) throw error;

      setShares((prev) =>
        prev.map((s) =>
          s.id === shareId
            ? { ...s, can_edit: permission === "edit", can_comment: permission !== "view" }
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
    const url = `${window.location.origin}/share/doc/${shareToken}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: "Link copied to clipboard" });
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
        .from("document_shares")
        .insert({
          document_id: documentId,
          user_id: member.user_id,
          email: null,
          can_edit: newSharePermission === "edit",
          can_comment: newSharePermission !== "view",
          invited_by: user?.id ?? (user as { user?: { id: string } })?.user?.id,
        })
        .select()
        .single();
      if (error) throw error;
      setShares((prev) => [...prev, { ...data, user: member }]);
      setMemberSearch("");
      setMemberDropdownOpen(false);
      toast({ title: `${member.full_name || member.email} added` });
    } catch (error) {
      console.error("Error adding share:", error);
      toast({ title: "Failed to add user", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const addShareByEmail = async (email: string) => {
    setSaving(true);
    try {
      if (!user) return;
      const { data, error } = await supabase
        .from("document_shares")
        .insert({
          document_id: documentId,
          user_id: null,
          email: email.trim(),
          can_edit: newSharePermission === "edit",
          can_comment: newSharePermission !== "view",
          invited_by: user?.id ?? (user as { user?: { id: string } })?.user?.id,
        })
        .select()
        .single();
      if (error) throw error;
      setShares((prev) => [...prev, { ...data }]);
      setMemberSearch("");
      setMemberDropdownOpen(false);
      toast({ title: `Invite sent to ${email}` });
    } catch (error) {
      console.error("Error adding share:", error);
      toast({ title: "Failed to invite user", variant: "destructive" });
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

  const displayMode = toDisplayMode(shareMode);
  const hasShareLink = shareMode !== "private" && shareToken;

  const getSharePermissionLabel = (share: DocumentShare) => {
    if (share.can_edit) return "Editor";
    if (share.can_comment) return "Commenter";
    return "Viewer";
  };

  const getAccessIcon = () => {
    if (displayMode === "project") return <Users className="h-4 w-4 text-blue-600" />;
    if (displayMode === "public") return <Globe className="h-4 w-4 text-green-600" />;
    return <Lock className="h-4 w-4 text-gray-500" />;
  };

  const getAccessIconBg = () => {
    if (displayMode === "project") return "bg-blue-100";
    if (displayMode === "public") return "bg-green-100";
    return "bg-gray-100";
  };

  const getAccessLabel = () => {
    if (displayMode === "project") return "Project members";
    if (displayMode === "public") return "Anyone with the link";
    return "Private";
  };

  const getAccessDescription = () => {
    if (displayMode === "project") return "Anyone in this project can open with the link";
    if (displayMode === "public") return "Anyone on the internet with the link can view";
    return "Only people with access can open with the link";
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="p-0 gap-0 max-w-lg overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">Share document</DialogTitle>
        <DialogDescription className="sr-only">Share &quot;{documentName}&quot; with others</DialogDescription>

        {/* Header — Google Drive style */}
        <div className="px-6 pt-5 pb-4">
          <h2 className="text-lg font-semibold text-gray-900 truncate">
            Share &ldquo;{documentName}&rdquo;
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
            {/* Add people input — owner only */}
            {canManageShare && (
              <div className="px-6 pb-4">
                <div className="relative">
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
                              Send email invitation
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
            )}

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

                {/* Shared users */}
                {shares.map((share) => (
                  <div
                    key={share.id}
                    className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={share.user?.avatar_url} />
                      <AvatarFallback className="text-xs bg-gray-100 text-gray-500">
                        {getUserInitials(share.user, share.email || undefined)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-700 truncate">
                        {share.user?.full_name || share.user?.email || share.email}
                      </div>
                      {share.user?.full_name && (
                        <div className="text-xs text-gray-400 truncate">
                          {share.user.email}
                        </div>
                      )}
                    </div>
                    {canManageShare ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="flex items-center gap-1 text-xs text-gray-600 hover:text-gray-900 rounded px-2 py-1 hover:bg-gray-100 transition-colors shrink-0">
                            {getSharePermissionLabel(share)}
                            <ChevronDown className="h-3 w-3" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-[140px]">
                          <DropdownMenuItem
                            onSelect={() => updateSharePermission(share.id, "view")}
                            className={!share.can_edit && !share.can_comment ? "font-medium" : ""}
                          >
                            Viewer
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => updateSharePermission(share.id, "comment")}
                            className={!share.can_edit && share.can_comment ? "font-medium" : ""}
                          >
                            Commenter
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => updateSharePermission(share.id, "edit")}
                            className={share.can_edit ? "font-medium" : ""}
                          >
                            Editor
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => removeShare(share)}
                            className="text-red-600 focus:text-red-600"
                          >
                            Remove access
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <span className="text-xs text-gray-500 shrink-0">
                        {getSharePermissionLabel(share)}
                      </span>
                    )}
                  </div>
                ))}

                {shares.length === 0 && (
                  <div className="px-2 py-2 text-xs text-gray-400">
                    No one else has access
                  </div>
                )}
              </div>
            </div>

            {/* General access — owner only */}
            {canManageShare && (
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
                            <div className={`text-sm ${displayMode === "private" ? "font-medium" : ""}`}>Private</div>
                            <div className="text-xs text-gray-400">Only people with access</div>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => updateShareMode("project")}>
                          <Users className="h-4 w-4 mr-2 text-blue-500" />
                          <div>
                            <div className={`text-sm ${displayMode === "project" ? "font-medium" : ""}`}>Project members</div>
                            <div className="text-xs text-gray-400">Anyone in this project</div>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => updateShareMode("public")}>
                          <Globe className="h-4 w-4 mr-2 text-green-500" />
                          <div>
                            <div className={`text-sm ${displayMode === "public" ? "font-medium" : ""}`}>Anyone with the link</div>
                            <div className="text-xs text-gray-400">Anyone on the internet</div>
                          </div>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <p className="text-xs text-gray-400 mt-0.5 ml-1">{getAccessDescription()}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#E4E7EB] flex items-center gap-2 min-w-0">
          {canManageShare && hasShareLink && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-sm border-[#E4E7EB] shrink-0"
                onClick={copyLink}
              >
                <LinkIcon className="h-3.5 w-3.5" />
                {copied ? "Copied!" : "Copy link"}
              </Button>
              <span className="text-xs text-gray-400 truncate min-w-0">
                {`${typeof window !== "undefined" ? window.location.origin : ""}/share/doc/${shareToken}`}
              </span>
            </>
          )}
          <div className="ml-auto shrink-0">
            <Button
              type="button"
              size="sm"
              className="bg-gray-900 text-white hover:bg-gray-800"
              onClick={onClose}
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
