"use client";

import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChannelCategory, ChatChannelWithMembers } from "@/lib/types/chat.types";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import {
  loadSidebarChannelOrder,
  saveSidebarChannelOrder,
  orderChannelsBySavedIds,
  orderTeamMembersBySavedUserIds,
  type SidebarChannelOrder,
} from "@/lib/chat/channel-sidebar-order";
import { createClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus, Hash, Search, Users, Inbox, Star, Clock, Globe, Circle, Mail, Briefcase, Loader2, MessageSquare, ChevronRight, ChevronDown, FolderPlus, Trash2, X, FolderOpen, MoreHorizontal, Pencil, Settings, Shield, StarOff, UserPlus, Volume2 } from "lucide-react";
import { VoiceChannelItem } from "@/components/chat/voice-channel-item";
import { VoiceControlBar } from "@/components/chat/voice-control-bar";
import { useVoiceChannel } from "@/contexts/voice-channel-context";
import { useVoiceParticipants } from "@/hooks/use-voice-participants";
import { InviteMemberDialog } from "@/components/team/invite-member-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChannelInfoModal } from "./channel-info-modal";

function categoryCollapseStorageKey(userId: string, projectId: string) {
  return `chat_category_collapsed_v1:${userId}:${projectId}`;
}

function loadCategoryCollapsed(
  userId: string,
  projectId: string
): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(
      categoryCollapseStorageKey(userId, projectId)
    );
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== "object") return {};
    const o = p as Record<string, unknown>;
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "boolean") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function saveCategoryCollapsed(
  userId: string,
  projectId: string,
  map: Record<string, boolean>
) {
  try {
    localStorage.setItem(
      categoryCollapseStorageKey(userId, projectId),
      JSON.stringify(map)
    );
  } catch {
    /* ignore */
  }
}

/** Persists alongside real category ids in `categoryCollapsed` / localStorage. */
const SIDEBAR_NO_CATEGORY_COLLAPSE_KEY = "__no_category__";

/** Same glyph, size, stroke, and tint for “Messages” search header and hit rows. */
function MessagesSearchGlyph({ className }: { className?: string }) {
  return (
    <MessageSquare
      className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground/40", className)}
      strokeWidth={2}
      aria-hidden
    />
  );
}

export type ChannelSidebarReorderItem = {
  channel_id: string;
  category_id: string | null;
  sidebar_position: number;
};

type ReorderChannelItem = ChannelSidebarReorderItem;

function buildChannelReorderPayload(
  sortedCats: ChannelCategory[],
  unc: ChatChannelWithMembers[],
  byCat: Map<string, ChatChannelWithMembers[]>
): ReorderChannelItem[] {
  const items: ReorderChannelItem[] = [];
  for (const cat of sortedCats) {
    const list = byCat.get(cat.id) || [];
    list.forEach((ch, i) => {
      items.push({
        channel_id: ch.id,
        category_id: cat.id,
        sidebar_position: i,
      });
    });
  }
  unc.forEach((ch, i) => {
    items.push({
      channel_id: ch.id,
      category_id: null,
      sidebar_position: i,
    });
  });
  return items;
}


/** Check if a drop ID targets the uncategorized zone. */

interface TeamMember {
  id: string;
  user_id: string;
  email?: string;
  role?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
}

interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

interface UserPresenceInfo {
  user_id: string;
  timezone?: string;
  online_at?: string;
  availability?: Record<string, DayAvailability>;
}

interface MessageSearchResult {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

interface RoomSidebarProps {
  projectId: string;
  channels: ChatChannelWithMembers[];
  channelCategories?: ChannelCategory[];
  isOwner?: boolean;
  onChannelsRefresh?: () => void;
  /** Apply reorder/move to parent state immediately (before API completes). */
  onSidebarReorderOptimistic?: (items: ChannelSidebarReorderItem[]) => void;
  selectedChannelId: string | null;
  onChannelSelect: (channelId: string, messageId?: string) => void;
  onCreateChannel: () => void;
  onStartDM: () => void;
  onCreateDM?: (userId: string) => void;
  onOpenInbox: () => void;
  userId: string;
  teamMembers: TeamMember[];
  loading?: boolean;
  unreadInboxCount?: number;
  isInboxOpen?: boolean;
  isOnline?: (userId: string) => boolean;
  getUserPresence?: (userId: string) => UserPresenceInfo | undefined;
  can?: (permission: string) => boolean;
  /** Per-channel permission overrides for the current user — shape: `{ [channelId]: { [permKey]: boolean } }` */
  channelPermissions?: Record<string, Record<string, boolean>>;
  dmAccessMode?: "none" | "all" | "specific";
  dmAllowedMemberIds?: string[];
}

export function RoomSidebar({
  projectId,
  channels,
  channelCategories = [],
  isOwner = false,
  onChannelsRefresh = () => {},
  onSidebarReorderOptimistic,
  selectedChannelId,
  onChannelSelect,
  onCreateChannel,
  onStartDM,
  onCreateDM,
  onOpenInbox,
  userId,
  teamMembers,
  loading = false,
  unreadInboxCount = 0,
  isInboxOpen = false,
  isOnline = () => false,
  getUserPresence = () => undefined,
  can = () => true,
  channelPermissions,
  dmAccessMode = "all",
  dmAllowedMemberIds = [],
}: RoomSidebarProps) {
  /**
   * True if the current user can manage (edit/delete) a specific channel.
   * Mirrors the backend resolution: owners always can; otherwise check the
   * per-channel override, then fall back to the project-level permission.
   */
  const canManageChannel = useCallback(
    (channelId: string): boolean => {
      if (isOwner) return true;
      const override = channelPermissions?.[channelId]?.chat_manage_channels;
      if (override === true) return true;
      if (override === false) return false;
      return can("chat_manage_channels");
    },
    [isOwner, channelPermissions, can],
  );
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MessageSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [sidebarOrder, setSidebarOrder] = useState<SidebarChannelOrder | null>(null);
  const [categoryCollapsed, setCategoryCollapsed] = useState<Record<string, boolean>>({});
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [createCategoryLoading, setCreateCategoryLoading] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<ChannelCategory | null>(null);
  const [deleteCategoryLoading, setDeleteCategoryLoading] = useState(false);
  const [renamingCategoryId, setRenamingCategoryId] = useState<string | null>(null);
  const [renameCategoryValue, setRenameCategoryValue] = useState("");
  /** Renders channel under DragOverlay so cross-category drags are not clipped by scroll overflow. */
  const [mainChannelsDragId, setMainChannelsDragId] = useState<string | null>(null);
  // Context menu state
  const [contextMenuChannel, setContextMenuChannel] = useState<ChatChannelWithMembers | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  // Background context menu (right-click empty space)
  const [bgContextMenuPos, setBgContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [bgContextMenuOpen, setBgContextMenuOpen] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  // Channel info modal (opened from context menu)
  const [infoModalChannel, setInfoModalChannel] = useState<ChatChannelWithMembers | null>(null);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [infoModalTab, setInfoModalTab] = useState<"about" | "members" | "permissions">("about");
  // Channel delete confirmation
  const [channelToDelete, setChannelToDelete] = useState<ChatChannelWithMembers | null>(null);
  const [deleteChannelLoading, setDeleteChannelLoading] = useState(false);
  const supabaseRef = useRef(createClient());
  const orderSnapshotRef = useRef({
    starredIds: [] as string[],
    mainIds: [] as string[],
    dmMemberIds: [] as string[],
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  useEffect(() => {
    setSidebarOrder(loadSidebarChannelOrder(userId, projectId));
  }, [userId, projectId]);

  useEffect(() => {
    setCategoryCollapsed(loadCategoryCollapsed(userId, projectId));
  }, [userId, projectId]);

  const sortedCategories = useMemo(
    () => [...channelCategories].sort((a, b) => a.position - b.position),
    [channelCategories]
  );

  // Debounced message search
  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    const channelIds = channels.map(c => c.id);
    if (channelIds.length === 0) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabaseRef.current
          .from("channel_messages")
          .select("id, channel_id, user_id, content, created_at")
          .ilike("content", `%${query}%`)
          .eq("is_deleted", false)
          .is("parent_id", null)
          .in("channel_id", channelIds)
          .order("created_at", { ascending: false })
          .limit(20);

        if (error) throw error;
        setSearchResults(data || []);
      } catch (err) {
        console.error("Message search error:", err);
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, channels]);

  const isSearching = searchQuery.trim().length > 0;

  const filteredChannels = channels.filter(channel => {
    if (!isSearching) return true;
    const channelName = channel.type === 'dm'
      ? getDMChannelName(channel, userId, teamMembers)
      : channel.name || '';
    return channelName.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const generalChannels = filteredChannels.filter(c => c.type === 'general');
  const regularChannels = filteredChannels.filter(c => c.type === 'channel');
  const voiceChannels = filteredChannels.filter(c => c.type === 'voice');
  const dmChannels = filteredChannels.filter(c => c.type === 'dm');

  // Voice participant tracking
  const voiceChannelIds = useMemo(() => voiceChannels.map(c => c.id), [voiceChannels]);
  const voiceParticipantsByChannel = useVoiceParticipants(voiceChannelIds, teamMembers);
  const { speakingUserIds } = useVoiceChannel();

  const starredChannels = filteredChannels.filter(c => {
    if (c.type === 'dm') return false;
    const membership = c.members?.find((m: any) => m.user_id === userId);
    return membership?.is_starred === true;
  });

  const unstarredGeneralChannels = generalChannels.filter(c => !starredChannels.some(s => s.id === c.id));
  const unstarredRegularChannels = regularChannels.filter(c => !starredChannels.some(s => s.id === c.id));

  const starredChannelsOrdered = useMemo(
    () => orderChannelsBySavedIds(starredChannels, sidebarOrder?.starred),
    [starredChannels, sidebarOrder?.starred]
  );

  const mainChannelsOrdered = useMemo(() => {
    return [...unstarredGeneralChannels, ...unstarredRegularChannels];
  }, [unstarredGeneralChannels, unstarredRegularChannels]);

  const { uncategorizedChannels, channelsByCategoryId } = useMemo(() => {
    const byCat = new Map<string, ChatChannelWithMembers[]>();
    sortedCategories.forEach((c) => byCat.set(c.id, []));
    const unc: ChatChannelWithMembers[] = [];
    for (const ch of mainChannelsOrdered) {
      if (ch.category_id && byCat.has(ch.category_id)) {
        byCat.get(ch.category_id)!.push(ch);
      } else {
        unc.push(ch);
      }
    }
    return {
      uncategorizedChannels: unc,
      channelsByCategoryId: byCat,
    };
  }, [mainChannelsOrdered, sortedCategories]);

  const otherMembers = teamMembers.filter(m => m.user_id !== userId);

  const visibleDmMembers = useMemo(() => {
    if (dmAccessMode === "specific") {
      return otherMembers.filter(
        (m) => dmAllowedMemberIds.includes(m.user_id) || dmAllowedMemberIds.includes(m.id)
      );
    }
    return otherMembers;
  }, [otherMembers, dmAccessMode, dmAllowedMemberIds]);

  const dmMembersOrdered = useMemo(
    () => orderTeamMembersBySavedUserIds(visibleDmMembers, sidebarOrder?.dmMembers),
    [visibleDmMembers, sidebarOrder?.dmMembers]
  );


  orderSnapshotRef.current = {
    starredIds: starredChannelsOrdered.map((c) => c.id),
    mainIds: [],
    dmMemberIds: dmMembersOrdered.map((m) => m.user_id),
  };

  const handleDragEndStarred = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const { starredIds, dmMemberIds } = orderSnapshotRef.current;
      const oldIndex = starredIds.indexOf(String(active.id));
      const newIndex = starredIds.indexOf(String(over.id));
      if (oldIndex < 0 || newIndex < 0) return;
      const next: SidebarChannelOrder = {
        starred: arrayMove([...starredIds], oldIndex, newIndex),
        main: [],
        dmMembers: dmMemberIds,
      };
      saveSidebarChannelOrder(userId, projectId, next);
      setSidebarOrder(next);
    },
    [projectId, userId]
  );

  const postChannelReorder = useCallback(
    async (items: ReorderChannelItem[]) => {
      if (!isOwner || items.length === 0) return;
      onSidebarReorderOptimistic?.(items);
      try {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/channels/reorder`,
          {
            method: "POST",
            body: JSON.stringify({ items }),
          }
        );
        if (!res.ok) {
          const t = await res.text();
          throw new Error(t || res.statusText);
        }
      } catch {
        onChannelsRefresh();
        toast({
          title: "Error",
          description: "Failed to save channel order",
          variant: "destructive",
        });
      }
    },
    [
      isOwner,
      projectId,
      onChannelsRefresh,
      onSidebarReorderOptimistic,
      toast,
    ]
  );


  const handleDragEndDm = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const { starredIds, dmMemberIds } = orderSnapshotRef.current;
      const oldIndex = dmMemberIds.indexOf(String(active.id));
      const newIndex = dmMemberIds.indexOf(String(over.id));
      if (oldIndex < 0 || newIndex < 0) return;
      const next: SidebarChannelOrder = {
        starred: starredIds,
        main: [],
        dmMembers: arrayMove([...dmMemberIds], oldIndex, newIndex),
      };
      saveSidebarChannelOrder(userId, projectId, next);
      setSidebarOrder(next);
    },
    [projectId, userId]
  );

  const handleCreateCategory = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const name = newCategoryName.trim();
      if (!name || !isOwner) return;
      setCreateCategoryLoading(true);
      try {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/categories`,
          {
            method: "POST",
            body: JSON.stringify({ name }),
          }
        );
        if (!res.ok) throw new Error(await res.text());
        setNewCategoryName("");
        setCreateCategoryOpen(false);
        onChannelsRefresh();
        toast({ title: "Category created" });
      } catch {
        toast({
          title: "Error",
          description: "Failed to create category",
          variant: "destructive",
        });
      } finally {
        setCreateCategoryLoading(false);
      }
    },
    [newCategoryName, isOwner, projectId, onChannelsRefresh, toast]
  );

  const toggleCategoryCollapsed = useCallback(
    (key: string) => {
      setCategoryCollapsed((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        saveCategoryCollapsed(userId, projectId, next);
        return next;
      });
    },
    [userId, projectId]
  );

  const confirmDeleteCategory = useCallback(async () => {
    if (!categoryToDelete || !isOwner) return;
    setDeleteCategoryLoading(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/categories/${categoryToDelete.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const t = await res.text();
        throw new Error(t || res.statusText);
      }
      setCategoryToDelete(null);
      onChannelsRefresh();
      toast({
        title: "Category deleted",
        description:
          "Channels from this category now appear in the main list without a category.",
      });
    } catch {
      toast({
        title: "Error",
        description: "Failed to delete category",
        variant: "destructive",
      });
    } finally {
      setDeleteCategoryLoading(false);
    }
  }, [categoryToDelete, isOwner, projectId, onChannelsRefresh, toast]);

  const handleRenameCategory = useCallback(
    async (categoryId: string) => {
      const name = renameCategoryValue.trim();
      if (!name || !isOwner) return;
      try {
        const res = await apiFetch(
          `/api/projects/${projectId}/chat/categories/${categoryId}`,
          { method: "PATCH", body: JSON.stringify({ name }) }
        );
        if (!res.ok) throw new Error(await res.text());
        setRenamingCategoryId(null);
        setRenameCategoryValue("");
        onChannelsRefresh();
      } catch {
        toast({
          title: "Error",
          description: "Failed to rename category",
          variant: "destructive",
        });
      }
    },
    [renameCategoryValue, isOwner, projectId, onChannelsRefresh, toast]
  );

  const handleMoveChannelToCategory = useCallback(
    (channelId: string, categoryId: string | null) => {
      if (!isOwner) return;
      const byCat = new Map<string, ChatChannelWithMembers[]>();
      sortedCategories.forEach(c => byCat.set(c.id, [...(channelsByCategoryId.get(c.id) || [])]));
      let unc = [...uncategorizedChannels];

      // Remove from current location
      let moved: ChatChannelWithMembers | undefined;
      for (const c of sortedCategories) {
        const arr = byCat.get(c.id)!;
        const i = arr.findIndex(x => x.id === channelId);
        if (i >= 0) { [moved] = arr.splice(i, 1); break; }
      }
      if (!moved) {
        const i = unc.findIndex(x => x.id === channelId);
        if (i >= 0) [moved] = unc.splice(i, 1);
      }
      if (!moved) return;

      // Insert into target
      const updated = { ...moved, category_id: categoryId };
      if (categoryId === null) {
        unc.push(updated);
      } else {
        const list = byCat.get(categoryId);
        if (list) list.push(updated);
      }

      void postChannelReorder(buildChannelReorderPayload(sortedCategories, unc, byCat));
      onChannelsRefresh();
    },
    [isOwner, sortedCategories, channelsByCategoryId, uncategorizedChannels, postChannelReorder, onChannelsRefresh]
  );

  const handleChannelContextMenu = useCallback(
    (e: React.MouseEvent, channel: ChatChannelWithMembers) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenuChannel(channel);
      setContextMenuPos({ x: e.clientX, y: e.clientY });
      setContextMenuOpen(true);
    },
    []
  );

  const handleBgContextMenu = useCallback(
    (e: React.MouseEvent) => {
      // Only trigger on direct clicks on the background, not on channels/buttons
      if ((e.target as HTMLElement).closest("button, [role='menuitem'], [data-channel-item]")) return;
      // No actionable items → suppress the native menu but don't show an empty dropdown.
      const canCreate = can("chat_create_channels") && isOwner;
      const canInvite = can("team_invite_members");
      if (!canCreate && !canInvite) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      setBgContextMenuPos({ x: e.clientX, y: e.clientY });
      setBgContextMenuOpen(true);
    },
    [can, isOwner]
  );

  const handleToggleStarFromMenu = useCallback(async (channel: ChatChannelWithMembers) => {
    const membership = channel.members.find((m: any) => m.user_id === userId);
    const currentlyStarred = membership?.is_starred === true;
    const newStarred = !currentlyStarred;
    try {
      const { error } = await supabaseRef.current
        .from("channel_members")
        .update({ is_starred: newStarred })
        .eq("channel_id", channel.id)
        .eq("user_id", userId);
      if (error) throw error;
      onChannelsRefresh();
      toast({ title: newStarred ? "Channel starred" : "Channel unstarred" });
    } catch {
      toast({ title: "Error", description: "Failed to update star", variant: "destructive" });
    }
  }, [userId, onChannelsRefresh, toast]);

  const confirmDeleteChannel = useCallback(async () => {
    if (!channelToDelete) return;
    if (!canManageChannel(channelToDelete.id)) return;
    setDeleteChannelLoading(true);
    try {
      const res = await apiFetch(
        `/api/projects/${projectId}/chat/channels/${channelToDelete.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = await res.text();
        console.error("[deleteChannel] backend error", {
          status: res.status,
          statusText: res.statusText,
          body,
        });
        let errorMessage = `${res.status} ${res.statusText}`;
        try {
          const parsed = JSON.parse(body);
          errorMessage = parsed.error || parsed.message || errorMessage;
        } catch {
          if (body) errorMessage = body;
        }
        toast({
          title: "Failed to delete channel",
          description: errorMessage,
          variant: "destructive",
        });
        return;
      }
      setChannelToDelete(null);
      onChannelsRefresh();
      toast({ title: "Channel deleted", description: `"${channelToDelete.name}" has been removed.` });
    } catch (err) {
      console.error("[deleteChannel] request failed", err);
      toast({
        title: "Failed to delete channel",
        description: err instanceof Error ? err.message : "Network error",
        variant: "destructive",
      });
    } finally {
      setDeleteChannelLoading(false);
    }
  }, [channelToDelete, canManageChannel, projectId, onChannelsRefresh, toast]);

  const dmChannelsByUserId = new Map<string, ChatChannelWithMembers>();
  dmChannels.forEach(channel => {
    const otherMember = channel.members.find((m: any) => m.user_id !== userId);
    if (otherMember) {
      dmChannelsByUserId.set(otherMember.user_id, channel);
    }
  });

  return (
    <aside className="w-full lg:w-[340px] h-full flex-shrink-0 p-0 lg:p-3 lg:pr-0 bg-white">
      <div className="h-full min-h-0 flex flex-col bg-white rounded-none lg:rounded-xl shadow-none lg:shadow-sm border-0 lg:border lg:border-gray-200 overflow-hidden">
        {/* Search */}
        <div className="px-3 pt-3 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/40 pointer-events-none" />
            <Input
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn(
                "h-9 text-[13px] rounded-lg pl-9 placeholder:text-muted-foreground/40 transition-all duration-150",
                "bg-gray-50 border border-gray-200/90",
                "focus-visible:bg-gray-50 focus-visible:ring-1 focus-visible:ring-gray-300 focus-visible:border-gray-300",
                searchQuery ? "pr-9" : "pr-3"
              )}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground/60 hover:text-foreground hover:bg-gray-200/80"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Catch-up / Inbox */}
        <div className={cn("px-3 pb-1", isSearching && "hidden")}>
          <button
            type="button"
            onClick={onOpenInbox}
            className={cn(
              "w-full flex items-center gap-3 py-2 px-3 rounded-xl text-sm cursor-pointer transition-all duration-150",
              isInboxOpen
                ? "bg-gray-100"
                : "hover:bg-gray-50"
            )}
          >
            <Inbox size={16} className={cn("flex-shrink-0", isInboxOpen ? "text-gray-700" : "text-gray-400")} />
            <span className={cn("flex-1 text-left text-[13px]", isInboxOpen ? "font-medium text-gray-900" : "text-gray-700")}>Catch-up</span>
            {unreadInboxCount > 0 && (
              <span className="size-2 rounded-full bg-blue-600 shrink-0" />
            )}
          </button>
        </div>

        {/* Native overflow so @dnd-kit drags work (Radix ScrollArea viewport often blocks them). */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden" onContextMenu={handleBgContextMenu}>
          <div className="px-3 pb-4">
            {loading ? (
              <div className="space-y-1">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="flex items-center gap-3 py-2 px-2">
                    <Skeleton className="h-9 w-9 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-20" />
                      <Skeleton className="h-3 w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isSearching ? (
              <>
                {/* Matching channels */}
                {filteredChannels.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center gap-1.5 px-2 py-1.5">
                      <Hash className="h-3 w-3 text-muted-foreground/40" />
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Channels</span>
                    </div>
                    <div className="space-y-px">
                      {filteredChannels.map(channel => (
                        <ChannelConversationItem
                          key={channel.id}
                          channel={channel}
                          isSelected={!isInboxOpen && channel.id === selectedChannelId}
                          onClick={() => onChannelSelect(channel.id)}
                          onContextMenu={(e) => handleChannelContextMenu(e, channel)}
                          userId={userId}
                          teamMembers={teamMembers}
                          isOnline={isOnline}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Message search results */}
                <div>
                  <div className="flex items-center gap-1.5 px-2 py-1.5">
                    <MessagesSearchGlyph />
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Messages</span>
                  </div>
                  {searchLoading ? (
                    <div className="flex items-center justify-center py-6">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground/40" />
                    </div>
                  ) : searchResults.length > 0 ? (
                    <div className="space-y-px">
                      {searchResults.map(result => {
                        const channel = channels.find(c => c.id === result.channel_id);
                        const channelName = channel
                          ? channel.type === 'dm'
                            ? getDMChannelName(channel, userId, teamMembers)
                            : channel.name || 'Unknown'
                          : 'Unknown';
                        const sender = teamMembers.find(m => m.user_id === result.user_id);
                        const senderName = sender?.full_name || sender?.email?.split('@')[0] || 'Unknown';

                        return (
                          <button
                            key={result.id}
                            type="button"
                            onClick={() => onChannelSelect(result.channel_id, result.id)}
                            className="w-full flex items-start gap-3 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150 hover:bg-gray-50"
                          >
                            <MessagesSearchGlyph className="mt-0.5" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[12px] text-muted-foreground/60 truncate">
                                  {senderName} in <span className="font-medium text-muted-foreground">{channelName}</span>
                                </span>
                                <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
                                  {formatTime(result.created_at)}
                                </span>
                              </div>
                              <p className="text-[13px] text-foreground truncate mt-0.5">
                                {highlightMatch(result.content, searchQuery)}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <Search className="h-5 w-5 text-muted-foreground/20 mb-2" />
                      <p className="text-[13px] text-muted-foreground/40">No messages found</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Starred Channels */}
                {starredChannelsOrdered.length > 0 && (
                  <div className="mb-3">
                    <div className="flex items-center gap-1.5 px-2 py-1.5">
                      <Star className="h-3 w-3 text-muted-foreground/40" />
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Favorited</span>
                    </div>
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEndStarred}
                    >
                      <SortableContext
                        items={starredChannelsOrdered.map((c) => c.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-px">
                          {starredChannelsOrdered.map((channel) => (
                            <SortableChannelRow key={channel.id} id={channel.id}>
                              <ChannelConversationItem
                                channel={channel}
                                isSelected={!isInboxOpen && channel.id === selectedChannelId}
                                onClick={() => onChannelSelect(channel.id)}
                                onContextMenu={(e) => handleChannelContextMenu(e, channel)}
                                userId={userId}
                                teamMembers={teamMembers}
                                isOnline={isOnline}
                                isStarred={true}
                                compact
                              />
                            </SortableChannelRow>
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  </div>
                )}

                {/* Channels Section (categorized + uncategorized) */}
                <div className="mb-3">
                  <div className="flex items-center px-2 py-1.5 gap-0.5">
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide flex-1">
                      Channels
                    </span>
                    <TooltipProvider delayDuration={300}>
                    {can("chat_create_channels") && isOwner && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => setCreateCategoryOpen(true)}
                            className="h-6 w-6 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                          >
                            <FolderPlus className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="text-xs">New category</TooltipContent>
                      </Tooltip>
                    )}
                    {can("chat_create_channels") && isOwner && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={onCreateChannel}
                            className="h-6 w-6 rounded-md flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="text-xs">New channel</TooltipContent>
                      </Tooltip>
                    )}
                    </TooltipProvider>
                  </div>
                  {mainChannelsOrdered.length === 0 &&
                  sortedCategories.length === 0 ? (
                    <div className="flex items-center gap-3 py-2 px-3 text-[13px] text-muted-foreground/40">
                      <Hash size={16} className="text-gray-300 flex-shrink-0" />
                      <span>No channels yet</span>
                    </div>
                  ) : (
                    <FlatChannelList
                      sortedCategories={sortedCategories}
                      channelsByCategoryId={channelsByCategoryId}
                      uncategorizedChannels={uncategorizedChannels}
                      categoryCollapsed={categoryCollapsed}
                      toggleCategoryCollapsed={toggleCategoryCollapsed}
                      renamingCategoryId={renamingCategoryId}
                      renameCategoryValue={renameCategoryValue}
                      setRenameCategoryValue={setRenameCategoryValue}
                      setRenamingCategoryId={setRenamingCategoryId}
                      handleRenameCategory={handleRenameCategory}
                      setCategoryToDelete={setCategoryToDelete}
                      can={can}
                      isOwner={isOwner}
                      isInboxOpen={isInboxOpen}
                      selectedChannelId={selectedChannelId}
                      onChannelSelect={onChannelSelect}
                      onChannelContextMenu={handleChannelContextMenu}
                      userId={userId}
                      teamMembers={teamMembers}
                      isOnline={isOnline}
                      handleMoveChannelToCategory={handleMoveChannelToCategory}
                      postChannelReorder={postChannelReorder}
                      sensors={sensors}
                      projectId={projectId}
                      onChannelsRefresh={onChannelsRefresh}
                    />
                  )}
                </div>

                {/* Voice Channels Section */}
                {voiceChannels.length > 0 && (
                  <div>
                    <div className="px-2 py-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Voice Channels</span>
                    </div>
                    {voiceChannels.map((vc) => (
                      <VoiceChannelItem
                        key={vc.id}
                        channel={vc}
                        projectId={projectId}
                        participants={voiceParticipantsByChannel.get(vc.id) || []}
                        speakingUserIds={speakingUserIds}
                      />
                    ))}
                  </div>
                )}

                {/* Direct Messages Section — hidden when DM access is "none" */}
                {dmAccessMode !== "none" && (
                <div>
                  <div className="px-2 py-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Direct Messages</span>
                  </div>
                  {dmMembersOrdered.length > 0 ? (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleDragEndDm}
                    >
                      <SortableContext
                        items={dmMembersOrdered.map((m) => m.user_id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-px">
                          {dmMembersOrdered.map((member) => {
                            const existingChannel = dmChannelsByUserId.get(member.user_id);
                            const isSelected =
                              !isInboxOpen && existingChannel?.id === selectedChannelId;
                            const hasUnread = existingChannel
                              ? (existingChannel.unread_count || 0) > 0
                              : false;

                            return (
                              <SortableChannelRow key={member.user_id} id={member.user_id}>
                                <DMConversationItem
                                  member={member}
                                  existingChannel={existingChannel}
                                  isSelected={isSelected}
                                  hasUnread={hasUnread}
                                  onClick={() => {
                                    if (existingChannel) {
                                      onChannelSelect(existingChannel.id);
                                    } else if (onCreateDM) {
                                      onCreateDM(member.user_id);
                                    } else {
                                      onStartDM();
                                    }
                                  }}
                                  isOnline={isOnline}
                                  getUserPresence={getUserPresence}
                                />
                              </SortableChannelRow>
                            );
                          })}
                        </div>
                      </SortableContext>
                    </DndContext>
                  ) : (
                    <div className="flex items-center gap-3 py-2 px-3 text-[13px] text-muted-foreground/40">
                      <Users size={16} className="text-gray-300 flex-shrink-0" />
                      <span>No team members</span>
                    </div>
                  )}
                </div>
                )}
              </>
            )}
          </div>
        </div>
        <VoiceControlBar />
      </div>
      <Dialog open={createCategoryOpen} onOpenChange={setCreateCategoryOpen}>
        <DialogContent className="p-0 gap-0 max-w-md overflow-hidden bg-white rounded-2xl">
          <DialogTitle className="sr-only">New category</DialogTitle>

          {/* Header */}
          <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <FolderOpen className="h-4 w-4 text-gray-500" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-semibold text-gray-900">New category</h2>
              <p className="text-xs text-gray-500">Group your channels together</p>
            </div>
          </div>

          <form onSubmit={handleCreateCategory}>
            <div className="px-5 py-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-500">Name</label>
                <Input
                  placeholder="Category name"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="h-9 text-sm"
                  autoFocus
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCreateCategoryOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={createCategoryLoading || !newCategoryName.trim()}
                className="bg-gray-900 text-white hover:bg-gray-800"
              >
                {createCategoryLoading && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                Create
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={categoryToDelete != null}
        onOpenChange={(open) => {
          if (!open && !deleteCategoryLoading) setCategoryToDelete(null);
        }}
      >
        <AlertDialogContent className="p-0 gap-0 max-w-sm overflow-hidden" onClose={() => { if (!deleteCategoryLoading) setCategoryToDelete(null); }}>
          {/* Header */}
          <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
              <Trash2 className="h-4 w-4 text-red-500" />
            </div>
            <div className="flex-1 min-w-0">
              <AlertDialogTitle className="text-base font-semibold text-gray-900">Delete this category?</AlertDialogTitle>
            </div>
          </div>

          <div className="px-5 py-4">
            <AlertDialogDescription className="text-sm text-gray-500 leading-relaxed">
              {categoryToDelete
                ? `Channels in "${categoryToDelete.name}" will appear outside any category in the sidebar. This removes the category for everyone on the team.`
                : null}
            </AlertDialogDescription>
          </div>

          <AlertDialogFooter className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 sm:space-x-0">
            <AlertDialogCancel disabled={deleteCategoryLoading} className="rounded-xl mt-0">
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              size="sm"
              disabled={deleteCategoryLoading}
              onClick={() => void confirmDeleteCategory()}
              className="bg-red-600 text-white hover:bg-red-700 rounded-xl"
            >
              {deleteCategoryLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                "Delete category"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Channel right-click context menu */}
      <DropdownMenu open={contextMenuOpen} onOpenChange={(open) => {
        if (!open) {
          setContextMenuOpen(false);
          setContextMenuChannel(null);
          setContextMenuPos(null);
        }
      }}>
        <DropdownMenuTrigger asChild>
          <div
            style={{
              position: "fixed",
              left: contextMenuPos?.x ?? 0,
              top: contextMenuPos?.y ?? 0,
              width: 0,
              height: 0,
              pointerEvents: "none",
            }}
          />
        </DropdownMenuTrigger>
        {contextMenuChannel && (
          <DropdownMenuContent
            align="start"
            side="bottom"
            sideOffset={2}
            className="w-52"
          >
            <DropdownMenuItem
              onClick={() => {
                setInfoModalChannel(contextMenuChannel);
                setInfoModalTab("about");
                setInfoModalOpen(true);
              }}
            >
              <Settings className="h-4 w-4 mr-2" />
              Channel Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setInfoModalChannel(contextMenuChannel);
                setInfoModalTab("permissions");
                setInfoModalOpen(true);
              }}
            >
              <Shield className="h-4 w-4 mr-2" />
              Permissions
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void handleToggleStarFromMenu(contextMenuChannel)}
            >
              {contextMenuChannel.members.find((m: any) => m.user_id === userId)?.is_starred ? (
                <>
                  <StarOff className="h-4 w-4 mr-2" />
                  Unfavorite
                </>
              ) : (
                <>
                  <Star className="h-4 w-4 mr-2" />
                  Favorite
                </>
              )}
            </DropdownMenuItem>
            {canManageChannel(contextMenuChannel.id) && contextMenuChannel.type !== "general" && (
              <DropdownMenuItem
                className="text-red-600 focus:text-red-600 focus:bg-red-50"
                onClick={() => setChannelToDelete(contextMenuChannel)}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Channel
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        )}
      </DropdownMenu>

      {/* Background right-click context menu (empty space) */}
      <DropdownMenu open={bgContextMenuOpen} onOpenChange={(open) => {
        if (!open) {
          setBgContextMenuOpen(false);
          setBgContextMenuPos(null);
        }
      }}>
        <DropdownMenuTrigger asChild>
          <div
            style={{
              position: "fixed",
              left: bgContextMenuPos?.x ?? 0,
              top: bgContextMenuPos?.y ?? 0,
              width: 0,
              height: 0,
              pointerEvents: "none",
            }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="bottom"
          sideOffset={2}
          className="w-48"
        >
          {can("chat_create_channels") && isOwner && (
            <DropdownMenuItem
              onClick={() => {
                setBgContextMenuOpen(false);
                onCreateChannel();
              }}
            >
              <Plus className="h-4 w-4 mr-2" />
              Create Channel
            </DropdownMenuItem>
          )}
          {can("chat_create_channels") && isOwner && (
            <DropdownMenuItem
              onClick={() => {
                setBgContextMenuOpen(false);
                setCreateCategoryOpen(true);
              }}
            >
              <FolderPlus className="h-4 w-4 mr-2" />
              Create Category
            </DropdownMenuItem>
          )}
          {can("team_invite_members") && (
            <DropdownMenuItem
              onClick={() => {
                setBgContextMenuOpen(false);
                setInviteDialogOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4 mr-2" />
              Invite to Project
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <InviteMemberDialog
        projectId={projectId}
        open={inviteDialogOpen}
        onOpenChange={setInviteDialogOpen}
        onInviteSent={() => {
          setInviteDialogOpen(false);
          onChannelsRefresh();
        }}
      />

      {/* Channel delete confirmation */}
      <AlertDialog
        open={channelToDelete != null}
        onOpenChange={(open) => {
          if (!open && !deleteChannelLoading) setChannelToDelete(null);
        }}
      >
        <AlertDialogContent
          className="p-0 gap-0 max-w-sm overflow-hidden"
          onClose={() => { if (!deleteChannelLoading) setChannelToDelete(null); }}
        >
          <div className="flex items-center gap-3 px-5 py-4 border-b border-[#E4E7EB]">
            <div className="h-9 w-9 rounded-full bg-red-50 flex items-center justify-center shrink-0">
              <Trash2 className="h-4 w-4 text-red-500" />
            </div>
            <div className="flex-1 min-w-0">
              <AlertDialogTitle className="text-base font-semibold text-gray-900">
                Delete this channel?
              </AlertDialogTitle>
            </div>
          </div>
          <div className="px-5 py-4">
            <AlertDialogDescription className="text-sm text-gray-500 leading-relaxed">
              {channelToDelete
                ? `All messages and files in "${channelToDelete.name}" will be permanently deleted. This cannot be undone.`
                : null}
            </AlertDialogDescription>
          </div>
          <AlertDialogFooter className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center justify-end gap-2 sm:space-x-0">
            <AlertDialogCancel disabled={deleteChannelLoading} className="rounded-xl mt-0">
              Cancel
            </AlertDialogCancel>
            <Button
              size="sm"
              disabled={deleteChannelLoading}
              onClick={() => void confirmDeleteChannel()}
              className="bg-red-600 text-white hover:bg-red-700 rounded-xl"
            >
              {deleteChannelLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                "Delete channel"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Channel info modal (opened from context menu) */}
      {infoModalChannel && (
        <ChannelInfoModal
          open={infoModalOpen}
          onOpenChange={(open) => {
            setInfoModalOpen(open);
            if (!open) setInfoModalChannel(null);
          }}
          channel={infoModalChannel}
          teamMembers={teamMembers}
          userId={userId}
          isOwner={isOwner}
          projectId={projectId}
          onChannelUpdated={onChannelsRefresh}
          isOnline={isOnline}
          getUserPresence={getUserPresence}
          globalCan={can}
          initialTab={infoModalTab}
        />
      )}
    </aside>
  );
}


/**
 * Single flat list of all channels with category headers as non-draggable dividers.
 * Channels can be dragged anywhere in the list. After drop, category assignment
 * is derived from position relative to category headers.
 */
function FlatChannelList({
  sortedCategories, channelsByCategoryId, uncategorizedChannels,
  categoryCollapsed, toggleCategoryCollapsed,
  renamingCategoryId, renameCategoryValue, setRenameCategoryValue, setRenamingCategoryId,
  handleRenameCategory, setCategoryToDelete,
  can, isOwner, isInboxOpen, selectedChannelId, onChannelSelect, onChannelContextMenu,
  userId, teamMembers, isOnline,
  handleMoveChannelToCategory, postChannelReorder, sensors, projectId, onChannelsRefresh,
}: {
  sortedCategories: ChannelCategory[];
  channelsByCategoryId: Map<string, ChatChannelWithMembers[]>;
  uncategorizedChannels: ChatChannelWithMembers[];
  categoryCollapsed: Record<string, boolean>;
  toggleCategoryCollapsed: (key: string) => void;
  renamingCategoryId: string | null;
  renameCategoryValue: string;
  setRenameCategoryValue: (v: string) => void;
  setRenamingCategoryId: (v: string | null) => void;
  handleRenameCategory: (id: string) => void;
  setCategoryToDelete: (cat: ChannelCategory) => void;
  can: (key: string) => boolean;
  isOwner: boolean;
  isInboxOpen: boolean;
  selectedChannelId: string | null;
  onChannelSelect: (id: string) => void;
  onChannelContextMenu: (e: React.MouseEvent, channel: ChatChannelWithMembers) => void;
  userId: string;
  teamMembers: TeamMember[];
  isOnline: (userId: string) => boolean;
  handleMoveChannelToCategory: (channelId: string, categoryId: string | null) => void;
  postChannelReorder: (items: { channel_id: string; category_id: string | null; sidebar_position: number }[]) => void;
  sensors: ReturnType<typeof useSensors>;
  projectId: string;
  onChannelsRefresh: () => void;
}) {
  const CAT_PREFIX = "__cat__";
  const GAP_PREFIX = "__gap__";

  // Build the "source of truth" flat order from props
  const buildFlatFromProps = useCallback(() => {
    const items: string[] = [];
    // Uncategorized first
    for (const ch of uncategorizedChannels) items.push(ch.id);
    // Then each category
    for (let i = 0; i < sortedCategories.length; i++) {
      items.push(GAP_PREFIX + i);
      items.push(CAT_PREFIX + sortedCategories[i].id);
      if (!categoryCollapsed[sortedCategories[i].id]) {
        for (const ch of (channelsByCategoryId.get(sortedCategories[i].id) || [])) items.push(ch.id);
      }
    }
    if (sortedCategories.length > 0) items.push(GAP_PREFIX + "end");
    return items;
  }, [uncategorizedChannels, sortedCategories, channelsByCategoryId, categoryCollapsed]);

  const [flatItems, setFlatItems] = useState<string[]>(buildFlatFromProps);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Track a fingerprint of the source data to detect genuine external changes
  const sourceFingerprint = useMemo(() => {
    const ids: string[] = [];
    for (const ch of uncategorizedChannels) ids.push(ch.id + ":" + (ch.category_id ?? ""));
    for (const cat of sortedCategories) {
      ids.push("CAT:" + cat.id + (categoryCollapsed[cat.id] ? ":c" : ""));
      for (const ch of (channelsByCategoryId.get(cat.id) || [])) ids.push(ch.id + ":" + cat.id);
    }
    return ids.join("|");
  }, [uncategorizedChannels, sortedCategories, channelsByCategoryId, categoryCollapsed]);

  const lastFingerprintRef = useRef(sourceFingerprint);
  // Ignore source changes for a short period after a drag to prevent bounce-back
  const dragCooldownRef = useRef(false);

  // Only rebuild flatItems when the source data genuinely changes (not from our own reorder)
  useEffect(() => {
    if (dragCooldownRef.current) return;
    if (sourceFingerprint !== lastFingerprintRef.current) {
      lastFingerprintRef.current = sourceFingerprint;
      setFlatItems(buildFlatFromProps());
    }
  }, [sourceFingerprint, buildFlatFromProps]);

  // All channels in a map for quick lookup
  const allChannelsMap = useMemo(() => {
    const map = new Map<string, ChatChannelWithMembers>();
    for (const ch of uncategorizedChannels) map.set(ch.id, ch);
    for (const [, list] of channelsByCategoryId) {
      for (const ch of list) map.set(ch.id, ch);
    }
    return map;
  }, [uncategorizedChannels, channelsByCategoryId]);

  /** Derive category assignments + order from a flat item list */
  const deriveFromFlat = (items: string[]) => {
    const byCat = new Map<string, ChatChannelWithMembers[]>();
    sortedCategories.forEach(c => byCat.set(c.id, []));
    const unc: ChatChannelWithMembers[] = [];
    const catOrder: string[] = [];
    let currentCatId: string | null = null;

    for (const id of items) {
      if (id.startsWith(GAP_PREFIX)) { currentCatId = null; continue; }
      if (id.startsWith(CAT_PREFIX)) {
        currentCatId = id.slice(CAT_PREFIX.length);
        catOrder.push(currentCatId);
        continue;
      }
      const ch = allChannelsMap.get(id);
      if (!ch) continue;
      if (currentCatId === null) {
        unc.push({ ...ch, category_id: null });
      } else {
        byCat.get(currentCatId)?.push({ ...ch, category_id: currentCatId });
      }
    }
    return { byCat, unc, catOrder };
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || !isOwner) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;
    if (activeId.startsWith(GAP_PREFIX)) return;

    // Prevent source data changes from overwriting for 2 seconds
    dragCooldownRef.current = true;
    setTimeout(() => { dragCooldownRef.current = false; }, 2000);

    if (activeId.startsWith(CAT_PREFIX)) {
      // ── Category drag: only reorder categories, don't touch channel assignments ──
      const draggedCatId = activeId.slice(CAT_PREFIX.length);
      const currentOrder = sortedCategories.map(c => c.id);
      const oldIdx = currentOrder.indexOf(draggedCatId);
      if (oldIdx < 0) return;

      // Determine new position based on what we dropped on
      let newIdx: number;
      if (overId.startsWith(CAT_PREFIX)) {
        newIdx = currentOrder.indexOf(overId.slice(CAT_PREFIX.length));
      } else if (overId.startsWith(GAP_PREFIX)) {
        // Gap index maps to category position
        const gapKey = overId.slice(GAP_PREFIX.length);
        if (gapKey === "end") {
          newIdx = currentOrder.length - 1;
        } else {
          newIdx = Math.max(0, parseInt(gapKey, 10));
          if (newIdx > oldIdx) newIdx = Math.min(newIdx, currentOrder.length - 1);
        }
      } else {
        // Dropped on a channel — find which category that channel is in
        const { catOrder: currentCatOrder } = deriveFromFlat(flatItems);
        let targetCatId: string | null = null;
        let inCat: string | null = null;
        for (const id of flatItems) {
          if (id.startsWith(GAP_PREFIX)) { inCat = null; continue; }
          if (id.startsWith(CAT_PREFIX)) { inCat = id.slice(CAT_PREFIX.length); continue; }
          if (id === overId) { targetCatId = inCat; break; }
        }
        if (targetCatId) {
          newIdx = currentCatOrder.indexOf(targetCatId);
        } else {
          // Dropped on uncategorized channel — move to end
          newIdx = currentOrder.length - 1;
        }
      }

      if (newIdx < 0 || newIdx === oldIdx) return;
      const newOrder = arrayMove(currentOrder, oldIdx, newIdx);

      // Rebuild flat items with new category order but same channel assignments
      const newFlat: string[] = [];
      // Uncategorized channels first (from current flat)
      for (const id of flatItems) {
        if (id.startsWith(GAP_PREFIX) || id.startsWith(CAT_PREFIX)) break;
        newFlat.push(id);
      }
      // Categories in new order
      for (let i = 0; i < newOrder.length; i++) {
        const catId = newOrder[i];
        newFlat.push(GAP_PREFIX + i);
        newFlat.push(CAT_PREFIX + catId);
        const list = channelsByCategoryId.get(catId) || [];
        if (!categoryCollapsed[catId]) {
          for (const ch of list) newFlat.push(ch.id);
        }
      }
      if (newOrder.length > 0) newFlat.push(GAP_PREFIX + "end");
      // Uncategorized channels at the end (from current flat, after all categories)
      let pastCategories = false;
      for (let i = flatItems.length - 1; i >= 0; i--) {
        if (flatItems[i].startsWith(GAP_PREFIX) && flatItems[i] === GAP_PREFIX + "end") { pastCategories = true; continue; }
        if (pastCategories && !flatItems[i].startsWith(GAP_PREFIX) && !flatItems[i].startsWith(CAT_PREFIX)) {
          // This is an uncategorized channel at the bottom — already added above
        }
      }

      setFlatItems(newFlat);
      lastFingerprintRef.current = "drag-" + Date.now();

      // Save category positions
      newOrder.forEach((catId, i) => {
        void apiFetch(`/api/projects/${projectId}/chat/categories/${catId}`, {
          method: "PATCH",
          body: JSON.stringify({ position: i }),
        });
      });
      // Also save channel order to reflect new category positions
      const { byCat, unc } = deriveFromFlat(newFlat);
      const orderedCats = newOrder.map(id => sortedCategories.find(c => c.id === id)!).filter(Boolean);
      void postChannelReorder(buildChannelReorderPayload(orderedCats, unc, byCat));
    } else {
      // ── Channel drag: reorder within the flat list ──
      const oldIndex = flatItems.indexOf(activeId);
      const newIndex = flatItems.indexOf(overId);
      if (oldIndex < 0 || newIndex < 0) return;
      const reordered = arrayMove(flatItems, oldIndex, newIndex);

      setFlatItems(reordered);

      const { byCat, unc, catOrder } = deriveFromFlat(reordered);

      lastFingerprintRef.current = (() => {
        const ids: string[] = [];
        for (const ch of unc) ids.push(ch.id + ":");
        for (const catId of catOrder) {
          ids.push("CAT:" + catId);
          for (const ch of (byCat.get(catId) || [])) ids.push(ch.id + ":" + catId);
        }
        return ids.join("|");
      })();

      const orderedCats = catOrder.map(id => sortedCategories.find(c => c.id === id)!).filter(Boolean);
      void postChannelReorder(buildChannelReorderPayload(orderedCats, unc, byCat));
    }
  };

  // Which category is being dragged? Its channels should look dragged too.
  const draggingCatId = draggingId?.startsWith(CAT_PREFIX) ? draggingId.slice(CAT_PREFIX.length) : null;
  const draggedCatChannelIds = useMemo(() => {
    if (!draggingCatId) return new Set<string>();
    return new Set((channelsByCategoryId.get(draggingCatId) || []).map(ch => ch.id));
  }, [draggingCatId, channelsByCategoryId]);

  // Pre-compute which channel IDs are inside a category (for indent)
  const inCategorySet = useMemo(() => {
    const set = new Set<string>();
    let inCat = false;
    for (const id of flatItems) {
      if (id.startsWith(GAP_PREFIX)) { inCat = false; continue; }
      if (id.startsWith(CAT_PREFIX)) { inCat = true; continue; }
      if (inCat) set.add(id);
    }
    return set;
  }, [flatItems]);

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={(e) => {
      setDraggingId(String(e.active.id));
    }} onDragEnd={(e) => { handleDragEnd(e); setDraggingId(null); }} onDragCancel={() => setDraggingId(null)}>
      <SortableContext items={flatItems} strategy={verticalListSortingStrategy}>
        <div className="space-y-px">
          {flatItems.map((id) => {
            // Gap spacers — thin uncategorized drop zones between categories
            if (id.startsWith(GAP_PREFIX)) {
              return (
                <SortableChannelRow key={id} id={id} dragDisabled>
                  <div className="h-2" />
                </SortableChannelRow>
              );
            }

            // Category headers
            if (id.startsWith(CAT_PREFIX)) {
              const catId = id.slice(CAT_PREFIX.length);
              const cat = sortedCategories.find(c => c.id === catId);
              if (!cat) return null;
              const collapsed = categoryCollapsed[catId];
              const list = channelsByCategoryId.get(catId) || [];
              return (
                <SortableChannelRow key={id} id={id} dragDisabled={!isOwner}>
                  <div className="flex items-center gap-0.5 pr-1 min-w-0 group/cat">
                    {renamingCategoryId === catId ? (
                      <div className="flex flex-1 items-center gap-1 px-2 py-1">
                        <Input
                          value={renameCategoryValue}
                          onChange={(e) => setRenameCategoryValue(e.target.value)}
                          className="h-7 text-[11px] font-medium uppercase tracking-wide border-[#E4E7EB]"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); handleRenameCategory(catId); }
                            if (e.key === "Escape") { setRenamingCategoryId(null); setRenameCategoryValue(""); }
                          }}
                          onBlur={() => { if (renameCategoryValue.trim()) handleRenameCategory(catId); else { setRenamingCategoryId(null); setRenameCategoryValue(""); } }}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleCategoryCollapsed(catId)}
                        className="flex flex-1 min-w-0 items-center gap-1 px-2 py-1.5 text-left rounded-md hover:bg-gray-50/80"
                      >
                        {collapsed ? (
                          <ChevronRight className="h-3 w-3 text-muted-foreground/45 flex-shrink-0" />
                        ) : (
                          <ChevronDown className="h-3 w-3 text-muted-foreground/45 flex-shrink-0" />
                        )}
                        <span className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide truncate">
                          {cat.name}
                        </span>
                        {!collapsed && list.length === 0 && (
                          <span className="text-[10px] text-muted-foreground/25 ml-1">empty</span>
                        )}
                      </button>
                    )}
                    {can("chat_create_channels") && isOwner && renamingCategoryId !== catId && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button type="button" onClick={(e) => e.stopPropagation()} className="flex-shrink-0 h-6 w-6 rounded-md flex items-center justify-center text-gray-400 opacity-0 group-hover/cat:opacity-100 hover:text-gray-600 hover:bg-gray-100 transition-all">
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-[160px]">
                          <DropdownMenuItem className="gap-2 text-[13px]" onClick={(e) => { e.stopPropagation(); setRenamingCategoryId(catId); setRenameCategoryValue(cat.name); }}>
                            <Pencil className="h-3.5 w-3.5" />Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-red-600 focus:text-red-600 focus:bg-red-50 gap-2 text-[13px]" onClick={(e) => { e.stopPropagation(); setCategoryToDelete(cat); }}>
                            <Trash2 className="h-3.5 w-3.5" />Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </SortableChannelRow>
              );
            }

            // Channel row
            const channel = allChannelsMap.get(id);
            if (!channel) return null;
            return (
              <SortableChannelRow key={id} id={id} dragDisabled={!isOwner} indented={inCategorySet.has(id)} ghosted={draggedCatChannelIds.has(id)}>
                <ChannelConversationItem
                  channel={channel}
                  isSelected={!isInboxOpen && channel.id === selectedChannelId}
                  onClick={() => onChannelSelect(channel.id)}
                  onContextMenu={(e) => onChannelContextMenu(e, channel)}
                  userId={userId}
                  teamMembers={teamMembers}
                  isOnline={isOnline}
                />
              </SortableChannelRow>
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function SortableChannelRow({
  id,
  children,
  dragDisabled = false,
  indented = false,
  ghosted = false,
}: {
  id: string;
  children: ReactNode;
  dragDisabled?: boolean;
  indented?: boolean;
  /** Visually muted — part of a category that's being dragged */
  ghosted?: boolean;
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id });

  // Only translateY — strip scale and horizontal to prevent crunch/jitter
  const style: CSSProperties = {
    transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined,
    // Dragged item follows cursor instantly; other items shift smoothly
    transition: isDragging ? "none" : (transition || "transform 150ms ease"),
    zIndex: isDragging ? 50 : undefined,
    position: isDragging ? "relative" as const : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex min-w-0 items-stretch rounded-lg",
        !dragDisabled && "touch-none cursor-grab active:cursor-grabbing [&_button]:cursor-grab [&_button]:active:cursor-grabbing",
        isDragging && "opacity-80 shadow-lg ring-1 ring-gray-200 bg-white",
        ghosted && !isDragging && "opacity-50"
      )}
      title={dragDisabled ? undefined : "Drag to reorder"}
      {...(!dragDisabled ? listeners : {})}
    >
      <div className={cn("min-w-0 flex-1", indented && "ml-3 pl-2 border-l border-gray-100")}>{children}</div>
    </div>
  );
}

interface ChannelConversationItemProps {
  channel: ChatChannelWithMembers;
  isSelected: boolean;
  onClick: () => void;
  userId: string;
  teamMembers: TeamMember[];
  isOnline: (userId: string) => boolean;
  isStarred?: boolean;
  compact?: boolean;
  onContextMenu?: (e: React.MouseEvent) => void;
}

function ChannelConversationItem({ channel, isSelected, onClick, userId, teamMembers, isOnline, isStarred = false, compact = false, onContextMenu }: ChannelConversationItemProps) {
  const hasUnread = (channel.unread_count || 0) > 0;
  const channelName = channel.name || 'Unnamed Channel';
  const lastMessage = (channel as any).last_message;
  const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
  const lastMessagePreview = lastMessage?.content || 'No messages yet';

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        onContextMenu={onContextMenu}
        className={cn(
          "w-full flex items-center gap-2 py-1.5 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
          isSelected ? "bg-gray-100" : "hover:bg-gray-50"
        )}
      >
        <Hash size={14} className={cn("flex-shrink-0", isSelected ? "text-gray-700" : "text-gray-400")} />
        <span className={cn(
          "text-[13px] truncate flex-1",
          hasUnread ? "font-semibold text-foreground" : "text-foreground"
        )}>
          {channelName}
        </span>
        {hasUnread && (
          <span className="size-1.5 rounded-full bg-gray-900 shrink-0" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={cn(
        "w-full flex items-center gap-3 py-2 pl-1 pr-2 rounded-lg text-left cursor-pointer transition-all duration-150",
        isSelected ? "bg-gray-100" : "hover:bg-gray-50"
      )}
    >
      <Hash size={16} className={cn("flex-shrink-0", isSelected ? "text-gray-700" : "text-gray-400")} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={cn("text-[13px] truncate", hasUnread ? "font-semibold text-foreground" : "text-foreground")}>
              {channelName}
            </span>
            {isStarred && <Star className="h-3 w-3 text-muted-foreground/40 flex-shrink-0" />}
          </div>
          {lastMessageTime && (
            <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">{lastMessageTime}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <p className={cn("text-[12px] truncate flex-1", hasUnread ? "text-muted-foreground" : "text-muted-foreground/50")}>
            {lastMessagePreview}
          </p>
          {hasUnread && (
            <span className="size-1.5 rounded-full bg-blue-500 shrink-0" />
          )}
        </div>
      </div>
    </button>
  );
}

interface DMConversationItemProps {
  member: TeamMember;
  existingChannel?: ChatChannelWithMembers;
  isSelected: boolean;
  hasUnread: boolean;
  onClick: () => void;
  isOnline: (userId: string) => boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function DMConversationItem({ member, existingChannel, isSelected, hasUnread, onClick, isOnline, getUserPresence }: DMConversationItemProps) {
  const memberName = member.full_name || member.email?.split('@')[0] || 'Unknown';
  const online = isOnline(member.user_id);
  const lastMessage = existingChannel ? (existingChannel as any).last_message : null;
  const lastMessageTime = lastMessage?.created_at ? formatTime(lastMessage.created_at) : '';
  const lastMessagePreview = lastMessage?.content || 'Start a conversation';

  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "w-full flex items-center gap-3 py-2 px-2 rounded-lg text-left cursor-pointer transition-all duration-150",
          isSelected
            ? "bg-gray-100"
            : "hover:bg-gray-50"
        )}
      >
        {/* Avatar with status popover */}
        <UserAvatarWithStatus
          member={member}
          memberName={memberName}
          online={online}
          getUserPresence={getUserPresence}
        />

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={cn(
                "text-[13px] truncate",
                hasUnread ? "font-semibold text-foreground" : "text-foreground"
              )}>
                {memberName}
              </span>
              <span className={cn(
                "h-1.5 w-1.5 rounded-full flex-shrink-0",
                online ? "bg-emerald-500" : "bg-gray-300"
              )} />
            </div>
            {lastMessageTime && (
              <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">
                {lastMessageTime}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <p className={cn(
              "text-[12px] truncate flex-1",
              hasUnread ? "text-muted-foreground" : "text-muted-foreground/50"
            )}>
              {lastMessagePreview}
            </p>
            {hasUnread && existingChannel && (
              <span className="size-1.5 rounded-full bg-blue-500 shrink-0" />
            )}
          </div>
        </div>
      </button>
    </div>
  );
}

/* ── User avatar with click-to-show availability popover ── */

interface UserAvatarWithStatusProps {
  member: TeamMember;
  memberName: string;
  online: boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function UserAvatarWithStatus({ member, memberName, online, getUserPresence }: UserAvatarWithStatusProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);

  const openPopover = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setPopoverOpen(true);
  };

  return (
    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
      <PopoverTrigger asChild>
        <span
          role="button"
          tabIndex={0}
          className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full focus:outline-none"
          onClick={openPopover}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPopover(e);
            }
          }}
        >
          <Avatar className="size-9">
            <AvatarImage src={member.avatar_url || undefined} alt={memberName} />
            <AvatarFallback className="text-xs bg-gray-100 text-muted-foreground">
              {getInitials(memberName)}
            </AvatarFallback>
          </Avatar>
          {/* Status indicator dot */}
          <span className={cn(
            "pointer-events-none absolute bottom-0 right-0 z-10 h-2.5 w-2.5 rounded-full border-2 border-white",
            online ? "bg-emerald-500" : "bg-gray-300"
          )} />
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        className="w-64 p-0 rounded-xl shadow-lg border border-gray-200"
        onClick={(e) => e.stopPropagation()}
      >
        <UserAvailabilityCard
          member={member}
          memberName={memberName}
          online={online}
          getUserPresence={getUserPresence}
        />
      </PopoverContent>
    </Popover>
  );
}

/* ── Availability card shown inside the popover ── */

interface UserAvailabilityCardProps {
  member: TeamMember;
  memberName: string;
  online: boolean;
  getUserPresence: (userId: string) => UserPresenceInfo | undefined;
}

function UserAvailabilityCard({ member, memberName, online, getUserPresence }: UserAvailabilityCardProps) {
  const presence = getUserPresence(member.user_id);
  const [currentTime, setCurrentTime] = useState<string>("");

  useEffect(() => {
    function updateTime() {
      if (presence?.timezone) {
        try {
          const time = new Date().toLocaleTimeString("en-US", {
            timeZone: presence.timezone,
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
          });
          setCurrentTime(time);
        } catch {
          setCurrentTime("");
        }
      }
    }

    updateTime();
    const interval = setInterval(updateTime, 30000); // update every 30s
    return () => clearInterval(interval);
  }, [presence?.timezone]);

  const formatTimezone = (tz: string) => {
    // Convert "America/New_York" to "New York" or "Europe/Oslo" to "Oslo"
    const parts = tz.split("/");
    return parts[parts.length - 1].replace(/_/g, " ");
  };

  return (
    <div className="p-4">
      {/* User info header */}
      <div className="flex items-center gap-3 mb-3">
        <div className="relative flex size-9 shrink-0 items-center justify-center">
          <Avatar className="size-9">
            <AvatarImage src={member.avatar_url || undefined} alt={memberName} />
            <AvatarFallback className="text-sm bg-gray-100 text-muted-foreground">
              {getInitials(memberName)}
            </AvatarFallback>
          </Avatar>
          <span className={cn(
            "pointer-events-none absolute bottom-0 right-0 z-10 h-2.5 w-2.5 rounded-full border-2 border-white",
            online ? "bg-emerald-500" : "bg-gray-300"
          )} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">{memberName}</p>
          <p className="text-xs text-muted-foreground">{member.role || "Member"}</p>
        </div>
      </div>

      {/* Status */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm">
          <Circle
            size={8}
            className={cn(
              "flex-shrink-0",
              online
                ? "fill-emerald-500 text-emerald-500"
                : "fill-gray-300 text-gray-300"
            )}
          />
          <span className={cn(
            "text-[13px]",
            online ? "text-emerald-600" : "text-muted-foreground"
          )}>
            {online ? "Online" : "Offline"}
          </span>
        </div>

        {member.email && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Mail size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span className="truncate">{member.email}</span>
          </div>
        )}

        {/* Timezone & local time */}
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Globe size={12} className="flex-shrink-0 text-muted-foreground/50" />
          <span>{presence?.timezone ? formatTimezone(presence.timezone) : "No timezone set"}</span>
        </div>

        {presence?.timezone && currentTime && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Clock size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span>Local time: {currentTime}</span>
          </div>
        )}

        {!online && presence?.online_at && (
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Clock size={12} className="flex-shrink-0 text-muted-foreground/50" />
            <span>Last seen {formatLastSeen(presence.online_at)}</span>
          </div>
        )}
      </div>

      {/* Working hours */}
      <AvailabilitySummary availability={presence?.availability} />
    </div>
  );
}

const AVAILABILITY_DAYS = [
  { key: "monday", label: "Mon" },
  { key: "tuesday", label: "Tue" },
  { key: "wednesday", label: "Wed" },
  { key: "thursday", label: "Thu" },
  { key: "friday", label: "Fri" },
  { key: "saturday", label: "Sat" },
  { key: "sunday", label: "Sun" },
];

const DEFAULT_AVAILABILITY: Record<string, DayAvailability> = {
  monday: { enabled: true, start: "09:00", end: "17:00" },
  tuesday: { enabled: true, start: "09:00", end: "17:00" },
  wednesday: { enabled: true, start: "09:00", end: "17:00" },
  thursday: { enabled: true, start: "09:00", end: "17:00" },
  friday: { enabled: true, start: "09:00", end: "17:00" },
  saturday: { enabled: false, start: "09:00", end: "17:00" },
  sunday: { enabled: false, start: "09:00", end: "17:00" },
};

function formatTime12(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hour12 = h % 12 || 12;
  const ampm = h < 12 ? "a" : "p";
  return m === 0 ? `${hour12}${ampm}` : `${hour12}:${String(m).padStart(2, "0")}${ampm}`;
}

function AvailabilitySummary({ availability }: { availability?: Record<string, DayAvailability> }) {
  const data = availability || DEFAULT_AVAILABILITY;

  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <div className="flex items-center gap-1.5 mb-2">
        <Briefcase size={11} className="text-muted-foreground/40" />
        <p className="text-[11px] font-medium text-muted-foreground/50 uppercase tracking-wide">Working hours</p>
      </div>
      <div className="space-y-0.5">
        {AVAILABILITY_DAYS.map(({ key, label }) => {
          const day = data[key];
          const enabled = day?.enabled;
          return (
            <div
              key={key}
              className={cn(
                "flex items-center justify-between py-0.5 text-[12px]",
                enabled ? "text-gray-600" : "text-gray-300",
              )}
            >
              <span className="w-8 font-medium">{label}</span>
              <span>
                {enabled
                  ? `${formatTime12(day.start)} – ${formatTime12(day.end)}`
                  : "Off"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function highlightMatch(content: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return content;

  const idx = content.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return content.length > 100 ? content.slice(0, 100) + "..." : content;

  // Show a window around the match
  const matchStart = idx;
  const matchEnd = idx + trimmed.length;
  const windowStart = Math.max(0, matchStart - 30);
  const windowEnd = Math.min(content.length, matchEnd + 50);

  const before = (windowStart > 0 ? "..." : "") + content.slice(windowStart, matchStart);
  const match = content.slice(matchStart, matchEnd);
  const after = content.slice(matchEnd, windowEnd) + (windowEnd < content.length ? "..." : "");

  return (
    <>
      {before}
      <span className="bg-yellow-100 text-yellow-900 rounded-sm px-0.5">{match}</span>
      {after}
    </>
  );
}

function formatLastSeen(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";
  return `${diffDays}d ago`;
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: false });
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffDays < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  } else {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
}

function getDMChannelName(channel: ChatChannelWithMembers, userId: string, teamMembers: TeamMember[]): string {
  const otherMember = channel.members.find((m: any) => m.user_id !== userId);
  if (!otherMember) return "Unknown";

  const member = teamMembers.find(tm => tm.user_id === otherMember.user_id);
  return member?.full_name || member?.email?.split('@')[0] || "Unknown User";
}

function getInitials(name?: string): string {
  if (!name) return "?";
  const parts = name.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}
