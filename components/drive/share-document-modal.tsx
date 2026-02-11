"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient, getSafeSession } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Globe,
  Users,
  Lock,
  UserPlus,
  Copy,
  Check,
  X,
  Trash2,
  Link as LinkIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/auth-context";
interface ShareDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  documentName: string;
  projectId: string;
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

export function ShareDocumentModal({
  isOpen,
  onClose,
  documentId,
  documentName,
  projectId,
}: ShareDocumentModalProps) {
  const [shareMode, setShareMode] = useState<ShareMode>("private");
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shares, setShares] = useState<DocumentShare[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [newShareEmail, setNewShareEmail] = useState("");
  const [newSharePermission, setNewSharePermission] = useState<"view" | "comment" | "edit">("comment");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  const supabase = createClient();
  const { user } = useAuth();

  const loadShareSettings = useCallback(async () => {
    setLoading(true);
    try {
      const session = await getSafeSession();
      const headers: HeadersInit = {};
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/projects/${projectId}/drive/files/${documentId}`, {
        credentials: "include",
        headers,
      });
      if (res.ok) {
        const { file: doc } = await res.json();
        if (doc) {
          setShareMode((doc.share_mode as ShareMode) || "private");
          setShareToken(doc.share_token ?? null);
        }
      }

      const { data: sharesData } = await supabase
        .from("document_shares")
        .select("*")
        .eq("document_id", documentId);

      const { data: membersData } = await supabase
        .from("project_members")
        .select("user_id")
        .eq("project_id", projectId);
      const userIds = (membersData || []).map((m) => m.user_id).filter(Boolean);
      let members: { user_id: string; email: string; full_name?: string; avatar_url?: string }[] = [];
      if (userIds.length > 0) {
        const { data: usersData } = await supabase
          .from("users")
          .select("id, email, full_name, avatar_url")
          .in("id", userIds);
        const userMap = new Map((usersData || []).map((u) => [u.id, u]));
        members = (membersData || []).map((m) => {
          const u = userMap.get(m.user_id);
          return {
            user_id: m.user_id,
            email: u?.email ?? "",
            full_name: u?.full_name,
            avatar_url: u?.avatar_url,
          };
        });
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

  const addShare = async () => {
    if (!newShareEmail.trim()) return;

    setSaving(true);
    try {
      if (!user) return;
      const member = projectMembers.find(
        (m) => m.email.toLowerCase() === newShareEmail.toLowerCase()
      );

      const { data, error } = await supabase
        .from("document_shares")
        .insert({
          document_id: documentId,
          user_id: member?.user_id || null,
          email: member ? null : newShareEmail.trim(),
          can_edit: newSharePermission === "edit",
          can_comment: newSharePermission !== "view",
          invited_by: user?.id ?? (user as { user?: { id: string } })?.user?.id,
        })
        .select()
        .single();

      if (error) throw error;

      setShares((prev) => [...prev, { ...data, user: member }]);
      setNewShareEmail("");

      if (shareMode === "private") {
        await updateShareMode("specific");
      }

      toast({ title: "User added" });
    } catch (error) {
      console.error("Error adding share:", error);
      toast({ title: "Failed to add user", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const removeShare = async (shareId: string) => {
    try {
      const { error } = await supabase
        .from("document_shares")
        .delete()
        .eq("id", shareId);

      if (error) throw error;

      setShares((prev) => prev.filter((s) => s.id !== shareId));
      toast({ title: "User removed" });
    } catch (error) {
      console.error("Error removing share:", error);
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

  const getShareUrl = () => {
    if (!shareToken) return "";
    return `${window.location.origin}/share/doc/${shareToken}`;
  };

  const getUserInitials = (user?: ProjectMember, email?: string) => {
    if (user?.full_name) {
      return user.full_name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    }
    return (user?.email || email || "?").charAt(0).toUpperCase();
  };

  const accessOptions: { value: ShareMode; icon: typeof Lock; label: string; desc: string }[] = [
    { value: "private", icon: Lock, label: "Private", desc: "Only you can access" },
    { value: "project", icon: Users, label: "Project members", desc: "Anyone in this project can view" },
    { value: "specific", icon: UserPlus, label: "Specific people", desc: "Only people you add can access" },
    { value: "public", icon: Globe, label: "Public", desc: "Anyone with the link can view" },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="p-0 gap-0 sm:max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogHeader className="sr-only">
          <DialogTitle>Share document</DialogTitle>
        </DialogHeader>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <LinkIcon className="h-4 w-4 text-gray-500" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm font-semibold text-gray-900">Share document</h2>
            <p className="text-xs text-gray-500 truncate">{documentName}</p>
          </div>
          <button onClick={onClose} className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">Loading...</div>
        ) : (
          <>
            {/* Access options */}
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">Who can access</p>
              <RadioGroup value={shareMode} onValueChange={updateShareMode} className="space-y-1">
                {accessOptions.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = shareMode === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-all",
                        isSelected
                          ? "bg-gray-900/[0.04] ring-1 ring-gray-900/[0.08]"
                          : "hover:bg-gray-50"
                      )}
                    >
                      <RadioGroupItem
                        value={opt.value}
                        className="sr-only"
                      />
                      <div className={cn(
                        "h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors",
                        isSelected ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-400"
                      )}>
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className={cn("text-[13px] font-medium", isSelected ? "text-gray-900" : "text-gray-700")}>
                          {opt.label}
                        </div>
                        <div className="text-[11px] text-gray-400">{opt.desc}</div>
                      </div>
                      {isSelected && (
                        <div className="h-4 w-4 rounded-full bg-gray-900 flex items-center justify-center shrink-0">
                          <Check className="h-2.5 w-2.5 text-white" />
                        </div>
                      )}
                    </label>
                  );
                })}
              </RadioGroup>
            </div>

            {/* Share link */}
            {shareMode !== "private" && shareToken && (
              <div className="px-5 pb-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">Share link</p>
                <div className="flex gap-1.5">
                  <Input
                    value={getShareUrl()}
                    readOnly
                    className="text-xs bg-gray-50 border-[#E4E7EB] h-8 font-mono text-gray-500"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 border-[#E4E7EB] shrink-0 gap-1.5 text-xs"
                    onClick={copyLink}
                  >
                    {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
              </div>
            )}

            {/* People with access */}
            {(shareMode === "specific" || shares.length > 0) && (
              <div className="px-5 pb-4">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">People with access</p>
                <div className="flex gap-1.5 mb-3">
                  <Input
                    value={newShareEmail}
                    onChange={(e) => setNewShareEmail(e.target.value)}
                    placeholder="Email address"
                    className="flex-1 h-8 text-xs border-[#E4E7EB]"
                    onKeyDown={(e) => e.key === "Enter" && addShare()}
                  />
                  <Select value={newSharePermission} onValueChange={(v: any) => setNewSharePermission(v)}>
                    <SelectTrigger className="w-24 h-8 text-xs border-[#E4E7EB]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="view">View</SelectItem>
                      <SelectItem value="comment">Comment</SelectItem>
                      <SelectItem value="edit">Edit</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button size="sm" className="h-8 px-3 text-xs" onClick={addShare} disabled={!newShareEmail.trim() || saving}>
                    Add
                  </Button>
                </div>

                {shares.length > 0 && (
                  <div className="space-y-1 max-h-44 overflow-y-auto">
                    {shares.map((share) => (
                      <div
                        key={share.id}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-gray-50 transition-colors group"
                      >
                        <Avatar className="h-7 w-7">
                          <AvatarImage src={share.user?.avatar_url} />
                          <AvatarFallback className="text-[10px] bg-gray-100 text-gray-500">
                            {getUserInitials(share.user, share.email || undefined)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-gray-700 truncate">
                            {share.user?.full_name || share.user?.email || share.email}
                          </div>
                          {share.user?.full_name && (
                            <div className="text-[11px] text-gray-400 truncate">
                              {share.user.email}
                            </div>
                          )}
                        </div>
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5 bg-gray-100 text-gray-500 font-normal">
                          {share.can_edit ? "Edit" : share.can_comment ? "Comment" : "View"}
                        </Badge>
                        <button
                          className="h-6 w-6 rounded-md flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-gray-200 transition-all text-gray-400"
                          onClick={() => removeShare(share.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
