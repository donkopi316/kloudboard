"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      const { data: doc } = await supabase
        .from("drive_files")
        .select("share_mode, share_token")
        .eq("id", documentId)
        .single();

      if (doc) {
        setShareMode((doc.share_mode as ShareMode) || "private");
        setShareToken(doc.share_token);
      }

      const { data: sharesData } = await supabase
        .from("document_shares")
        .select("*")
        .eq("document_id", documentId);

      const { data: members } = await supabase
        .from("project_members")
        .select("user_id, email, full_name, avatar_url")
        .eq("project_id", projectId);

      setProjectMembers(members || []);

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
      if (!user) return;
      let token = shareToken;
      if (mode !== "private" && !token) {
        token = `${documentId.slice(0, 8)}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      }

      const { error } = await supabase
        .from("drive_files")
        .update({
          share_mode: mode,
          share_token: mode !== "private" ? token : null,
          shared_at: mode !== "private" ? new Date().toISOString() : null,
          shared_by: mode !== "private" ? user?.user.id : null,
        })
        .eq("id", documentId);

      if (error) throw error;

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
          invited_by: user?.user.id,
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

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LinkIcon className="h-5 w-5" />
            Share "{documentName}"
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="py-8 text-center text-muted-foreground">Loading...</div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-3">
              <Label>Who can access</Label>
              <RadioGroup
                value={shareMode}
                onValueChange={(v) => updateShareMode(v as ShareMode)}
                className="space-y-2"
              >
                <label
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                    shareMode === "private" ? "border-blue-500 bg-blue-50" : "hover:bg-gray-50"
                  )}
                >
                  <RadioGroupItem value="private" />
                  <Lock className="h-5 w-5 text-gray-500" />
                  <div className="flex-1">
                    <div className="font-medium">Private</div>
                    <div className="text-sm text-muted-foreground">Only you can access</div>
                  </div>
                </label>

                <label
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                    shareMode === "project" ? "border-blue-500 bg-blue-50" : "hover:bg-gray-50"
                  )}
                >
                  <RadioGroupItem value="project" />
                  <Users className="h-5 w-5 text-gray-500" />
                  <div className="flex-1">
                    <div className="font-medium">Project members</div>
                    <div className="text-sm text-muted-foreground">Anyone in this project can view</div>
                  </div>
                </label>

                <label
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                    shareMode === "specific" ? "border-blue-500 bg-blue-50" : "hover:bg-gray-50"
                  )}
                >
                  <RadioGroupItem value="specific" />
                  <UserPlus className="h-5 w-5 text-gray-500" />
                  <div className="flex-1">
                    <div className="font-medium">Specific people</div>
                    <div className="text-sm text-muted-foreground">Only people you add can access</div>
                  </div>
                </label>

                <label
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                    shareMode === "public" ? "border-blue-500 bg-blue-50" : "hover:bg-gray-50"
                  )}
                >
                  <RadioGroupItem value="public" />
                  <Globe className="h-5 w-5 text-gray-500" />
                  <div className="flex-1">
                    <div className="font-medium">Public</div>
                    <div className="text-sm text-muted-foreground">Anyone with the link can view</div>
                  </div>
                </label>
              </RadioGroup>
            </div>

            {shareMode !== "private" && shareToken && (
              <div className="space-y-2">
                <Label>Share link</Label>
                <div className="flex gap-2">
                  <Input
                    value={getShareUrl()}
                    readOnly
                    className="text-sm bg-gray-50"
                  />
                  <Button variant="outline" size="icon" onClick={copyLink}>
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            )}

            {(shareMode === "specific" || shares.length > 0) && (
              <div className="space-y-3">
                <Label>People with access</Label>
                
                <div className="flex gap-2">
                  <Input
                    value={newShareEmail}
                    onChange={(e) => setNewShareEmail(e.target.value)}
                    placeholder="Email address"
                    className="flex-1"
                    onKeyDown={(e) => e.key === "Enter" && addShare()}
                  />
                  <Select value={newSharePermission} onValueChange={(v: any) => setNewSharePermission(v)}>
                    <SelectTrigger className="w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="view">View</SelectItem>
                      <SelectItem value="comment">Comment</SelectItem>
                      <SelectItem value="edit">Edit</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button onClick={addShare} disabled={!newShareEmail.trim() || saving}>
                    Add
                  </Button>
                </div>

                {shares.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {shares.map((share) => (
                      <div
                        key={share.id}
                        className="flex items-center gap-3 p-2 rounded-lg bg-gray-50"
                      >
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={share.user?.avatar_url} />
                          <AvatarFallback className="text-xs">
                            {getUserInitials(share.user, share.email || undefined)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">
                            {share.user?.full_name || share.user?.email || share.email}
                          </div>
                          {share.user?.full_name && (
                            <div className="text-xs text-muted-foreground truncate">
                              {share.user.email}
                            </div>
                          )}
                        </div>
                        <Badge variant="secondary" className="text-xs">
                          {share.can_edit ? "Edit" : share.can_comment ? "Comment" : "View"}
                        </Badge>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => removeShare(share.id)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
