"use client";

import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  full_name?: string;
  is_owner?: boolean;
}

interface CreateChannelModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  currentUserId: string;
  teamMembers: TeamMember[];
  onSuccess: () => void;
}

export function CreateChannelModal({
  open,
  onOpenChange,
  projectId,
  currentUserId,
  teamMembers,
  onSuccess,
}: CreateChannelModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const submittingRef = useRef(false);
  const { can } = useProjectPermissions(projectId);
  const canCreateChannel = can("chat_create_channels");

  // Ensure creator is always selected when modal is open (default and cannot be changed)
  useEffect(() => {
    if (open) {
      setSelectedMembers((prev) =>
        prev.includes(currentUserId) ? prev : [currentUserId, ...prev]
      );
    }
  }, [open, currentUserId]);

  const ensureCreatorSelected = (ids: string[]) =>
    ids.includes(currentUserId) ? ids : [currentUserId, ...ids];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (submittingRef.current || loading) {
      console.warn("[CreateChannel] Already submitting, ignoring duplicate request");
      return;
    }

    if (!name.trim()) {
      toast({
        title: "Error",
        description: "Channel name is required",
        variant: "destructive",
      });
      return;
    }

    if (selectedMembers.length === 0) {
      toast({
        title: "Error",
        description: "Please select at least one member",
        variant: "destructive",
      });
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const supabase = createClient();
      const session = await supabase.auth.getSession();
      const accessToken = session.data.session?.access_token;

      console.log("[CreateChannel] Session check:", {
        hasSession: !!session.data.session,
        hasAccessToken: !!accessToken,
        tokenPrefix: accessToken?.substring(0, 20),
      });

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      } else {
        console.warn("[CreateChannel] No access token available");
      }

      const rawBase =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        process.env.NEXT_PUBLIC_BASE_URL ||
        "http://localhost:5000";
      const base = rawBase.replace(/\/$/, "").replace(/\/api$/, "");
      const apiUrl = `${base}/api/projects/${projectId}/chat/channels`;

      console.log("[CreateChannel] Sending request:", {
        url: apiUrl,
        hasAuthHeader: !!headers["Authorization"],
      });

      const response = await fetch(apiUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          member_ids: selectedMembers,
        }),
      });

      if (!response.ok) {
        let errorMessage = "Failed to create channel";
        try {
          const error = await response.json();
          errorMessage = error.error || error.message || errorMessage;
          console.error("[CreateChannel] Backend error:", error);
        } catch (parseError) {
          const errorText = await response.text().catch(() => "");
          errorMessage = errorText || `HTTP ${response.status}: ${response.statusText}`;
          console.error("[CreateChannel] Failed to parse error response:", errorText);
        }
        throw new Error(errorMessage);
      }

      const result = await response.json();
      console.log("[CreateChannel] Channel created:", result);

      toast({
        title: "Success",
        description: "Channel created successfully",
      });

      setName("");
      setDescription("");
      setSelectedMembers([]);
      onOpenChange(false);

    } catch (error: any) {
      console.error("Error creating channel:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to create channel",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      submittingRef.current = false;
    }
  };

  const otherMembers = teamMembers.filter(
    (m) => !m.is_owner && m.user_id !== currentUserId
  );
  const creatorInTeam = teamMembers.find((m) => m.user_id === currentUserId);
  const creatorDisplay: TeamMember = creatorInTeam ?? {
    id: currentUserId,
    user_id: currentUserId,
    full_name: "You",
    email: "",
  };
  const membersForList: TeamMember[] = [creatorDisplay, ...otherMembers];

  const toggleMember = (userId: string) => {
    if (userId === currentUserId) return;
    setSelectedMembers((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const selectAll = () => {
    setSelectedMembers(
      ensureCreatorSelected(otherMembers.map((m) => m.user_id))
    );
  };

  const deselectAll = () => {
    setSelectedMembers([currentUserId]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]" style={{ backgroundColor: '#ffffff' }}>
        <DialogHeader>
          <DialogTitle>Create New Channel</DialogTitle>
          <DialogDescription>
            Create a new channel and select team members to add
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Channel Name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., marketing, design, announcements"
              disabled={loading}
              style={{ borderRadius: '5px' }}
              className="[&>input]:rounded-[5px] shadow-none"
            />
          </div>

          <div>
            <Label htmlFor="description">Description (optional)</Label>
            <Input
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this channel about?"
              disabled={loading}
              style={{ borderRadius: '5px' }}
              className="[&>input]:rounded-[5px] shadow-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Add Members</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={selectAll}
                  disabled={loading}
                  className="h-7 text-xs"
                  style={{ borderRadius: '5px' }}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={deselectAll}
                  disabled={loading}
                  className="h-7 text-xs"
                  style={{ borderRadius: '5px' }}
                >
                  Clear
                </Button>
              </div>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto border border-[#e2e5e9] p-3" style={{ borderRadius: '5px' }}>
              {membersForList.length === 0 ? (
                <p className="text-sm text-muted-foreground">No team members available</p>
              ) : (
                membersForList.map((member) => {
                  const isCreator = member.user_id === currentUserId;
                  return (
                    <div key={member.user_id} className="flex items-center space-x-2">
                      <Checkbox
                        id={member.user_id}
                        checked={selectedMembers.includes(member.user_id)}
                        onCheckedChange={() => toggleMember(member.user_id)}
                        disabled={loading || isCreator}
                      />
                      <label
                        htmlFor={member.user_id}
                        className={`text-sm font-medium leading-none ${isCreator ? "cursor-default opacity-90" : "peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"}`}
                      >
                        {member.full_name || member.email || `User ${member.user_id.substring(0, 8)}`}
                      </label>
                    </div>
                  );
                })
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {selectedMembers.length} member{selectedMembers.length !== 1 ? 's' : ''} selected
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              style={{
                borderRadius: '5px',
                height: '28px',
                padding: '4px 16px',
                fontSize: '14px'
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!canCreateChannel || loading || selectedMembers.length === 0}
              style={{
                borderRadius: '5px',
                height: '28px',
                padding: '4px 16px',
                fontSize: '14px',
                backgroundColor: canCreateChannel && selectedMembers.length > 0 ? '#155dfc' : undefined,
                color: canCreateChannel && selectedMembers.length > 0 ? '#ffffff' : undefined,
                borderColor: canCreateChannel && selectedMembers.length > 0 ? '#155dfc' : undefined
              }}
              className={canCreateChannel && selectedMembers.length > 0 ? 'hover:bg-[#1249cc]' : ''}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Channel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
