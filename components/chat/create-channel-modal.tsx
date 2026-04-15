"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Hash, Check, Volume2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ChannelCategory } from "@/lib/types/chat.types";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string;
  role?: string;
  is_owner?: boolean;
  avatar_url?: string | null;
}

interface CreateChannelModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  currentUserId: string;
  teamMembers?: TeamMember[];
  onSuccess: () => void;
}

export function CreateChannelModal({
  open,
  onOpenChange,
  projectId,
  currentUserId,
  teamMembers = [],
  onSuccess,
}: CreateChannelModalProps) {
  const [channelType, setChannelType] = useState<"channel" | "voice">("channel");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [sidebarCategories, setSidebarCategories] = useState<ChannelCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    (async () => {
      try {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/categories`
        );
        if (!res.ok) return;
        const j = (await res.json()) as { categories?: ChannelCategory[] };
        const list = j.categories || [];
        setSidebarCategories(
          [...list].sort((a, b) => a.position - b.position)
        );
      } catch {
        setSidebarCategories([]);
      }
    })();
  }, [open, projectId]);

  const toggleMember = (userId: string) => {
    setSelectedMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };

  const handleClose = () => {
    setChannelType("channel");
    setName("");
    setDescription("");
    setSelectedMemberIds(new Set());
    setSelectedCategoryId("");
    onOpenChange(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Channel name is required",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await apiFetch(`/api/projects/${projectId}/chat/channels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          member_ids: [...selectedMemberIds],
          ...(channelType !== "channel" ? { type: channelType } : {}),
          ...(selectedCategoryId
            ? { category_id: selectedCategoryId }
            : {}),
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to create channel");
      }

      toast({ title: "Channel created" });

      setName("");
      setDescription("");
      setSelectedMemberIds(new Set());
      setSelectedCategoryId("");
      onOpenChange(false);
      onSuccess();
    } catch (error: any) {
      console.error("Error creating channel:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to create channel",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); else onOpenChange(true); }}>
      <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl">
        <DialogTitle className="sr-only">New Channel</DialogTitle>
        <DialogDescription className="sr-only">Create a new channel</DialogDescription>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
          <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            {channelType === "voice" ? (
              <Volume2 className="h-4 w-4 text-gray-500" />
            ) : (
              <Hash className="h-4 w-4 text-gray-500" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">New channel</h2>
            <p className="text-xs text-gray-500">Create a channel for your team</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-5 py-4 space-y-3">
            {/* Channel type toggle */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">Type</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setChannelType("channel")}
                  className={`flex-1 flex items-center justify-center gap-2 h-9 rounded-lg text-sm font-medium transition-colors ${
                    channelType === "channel"
                      ? "bg-gray-900 text-white"
                      : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                  }`}
                >
                  <Hash size={14} />
                  Text
                </button>
                <button
                  type="button"
                  onClick={() => setChannelType("voice")}
                  className={`flex-1 flex items-center justify-center gap-2 h-9 rounded-lg text-sm font-medium transition-colors ${
                    channelType === "voice"
                      ? "bg-gray-900 text-white"
                      : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                  }`}
                >
                  <Volume2 size={14} />
                  Voice
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">Name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Channel name"
                disabled={loading}
                className="h-9 text-sm"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">
                Description <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this channel about?"
                disabled={loading}
                className="h-9 text-sm"
              />
            </div>

            {sidebarCategories.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">
                  Category <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <Select
                  value={selectedCategoryId || "__none__"}
                  onValueChange={(v) =>
                    setSelectedCategoryId(v === "__none__" ? "" : v)
                  }
                  disabled={loading}
                >
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="No category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No category</SelectItem>
                    {sidebarCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Members section */}
          {teamMembers.filter((m) => m.user_id !== currentUserId).length > 0 && (
            <div className="border-t border-[#E4E7EB]">
              <div className="flex items-center justify-between px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-gray-500">Add members</span>
                  {selectedMemberIds.size > 0 && (
                    <span className="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full tabular-nums">
                      {selectedMemberIds.size}
                    </span>
                  )}
                </div>
              </div>

              <div className="px-5 pb-4 space-y-0.5 max-h-[200px] overflow-y-auto">
                {teamMembers.filter((m) => m.user_id !== currentUserId).map((member) => {
                  const isSelected = selectedMemberIds.has(member.user_id);
                  const displayName = member.full_name || member.email || `User ${member.user_id.substring(0, 8)}`;
                  const initials = member.full_name
                    ? member.full_name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
                    : (member.email || "?").charAt(0).toUpperCase();

                  return (
                    <button
                      key={member.user_id}
                      type="button"
                      onClick={() => toggleMember(member.user_id)}
                      disabled={loading}
                      className="w-full flex items-center gap-3 h-10 px-2 rounded-lg hover:bg-gray-50 transition-colors text-left"
                    >
                      <Avatar className="h-7 w-7 shrink-0">
                        <AvatarImage src={member.avatar_url || undefined} alt="" />
                        <AvatarFallback className="bg-gray-100 text-[10px] font-medium text-gray-500">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] text-gray-700 truncate">{displayName}</p>
                        {member.full_name && member.email && (
                          <p className="text-[11px] text-gray-400 truncate">{member.email}</p>
                        )}
                      </div>
                      <div
                        className={`h-5 w-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${isSelected
                            ? "bg-gray-900 border-gray-900"
                            : "border-gray-300"
                          }`}
                      >
                        {isSelected && <Check className="h-3 w-3 text-white" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClose}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={loading || !name.trim()}
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              {loading && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
              Create
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
